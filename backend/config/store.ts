import fs from "fs";
import path from "path";
import mongoose from "mongoose";

import {
  ActivityLogModel,
  BranchModel,
  CallModel,
  DepartmentModel,
  FollowUpModel,
  LeadModel,
  NotificationModel,
  TelephonyConfigModel,
  UserModel,
} from "../models/mongooseModels";

import type {
  ActivityLogRecord,
  DatabaseSnapshot,
  NotificationRecord,
} from "../types";

import { generateObjectId } from "../utils/security";
import { buildInitialSeed } from "./seedData";

const DATA_DIR = path.resolve(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "myconnect.db.json");

class DataStore {
  private data: DatabaseSnapshot;
  private mongoConnected = false;
  private initialized = false;

  constructor() {
    this.data = buildInitialSeed();
  }

  async init(): Promise<void> {
    if (this.initialized) return;

    const mongoUri = process.env.MONGODB_URI?.trim();

    if (mongoUri) {
      try {
        await mongoose.connect(mongoUri, {
          serverSelectionTimeoutMS: 5000,
        });

        this.mongoConnected = true;

        await this.syncFromMongoOrSeed();

        this.initialized = true;

        console.log("[MY CONNECT] Connected to MongoDB via Mongoose.");
        return;
      } catch (err) {
        console.warn(
          "[MY CONNECT] MongoDB connection unavailable, falling back to local persistent store:",
          (err as Error).message
        );
      }
    }

    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    if (fs.existsSync(DATA_FILE)) {
      try {
        const raw = fs.readFileSync(DATA_FILE, "utf-8");
        const parsed = JSON.parse(raw) as DatabaseSnapshot;

        if (
          parsed &&
          Array.isArray(parsed.users) &&
          parsed.users.length > 0 &&
          parsed.telephonyConfig
        ) {
          this.data = parsed;
        } else {
          this.data = buildInitialSeed();
          this.persistLocal();
        }
      } catch {
        this.data = buildInitialSeed();
        this.persistLocal();
      }
    } else {
      this.data = buildInitialSeed();
      this.persistLocal();
    }

    this.initialized = true;
  }

  private async syncFromMongoOrSeed(): Promise<void> {
    const userCount = await UserModel.countDocuments();

    if (userCount === 0) {
      const seed = buildInitialSeed();

      // Seed records use string IDs and ISO date strings.
      // MongoDB converts these values according to the schemas.
      await BranchModel.insertMany(seed.branches as any[]);
      await DepartmentModel.insertMany(seed.departments as any[]);
      await UserModel.insertMany(seed.users as any[]);
      await LeadModel.insertMany(seed.leads as any[]);
      await CallModel.insertMany(seed.calls as any[]);
      await FollowUpModel.insertMany(seed.followUps as any[]);
      await NotificationModel.insertMany(seed.notifications as any[]);
      await ActivityLogModel.insertMany(seed.activityLogs as any[]);

      await TelephonyConfigModel.create(seed.telephonyConfig);

      this.data = seed;
      return;
    }

    const [
      branches,
      departments,
      users,
      leads,
      calls,
      followUps,
      notifications,
      activityLogs,
      telephonyConfig,
    ] = await Promise.all([
      BranchModel.find().lean(),
      DepartmentModel.find().lean(),
      UserModel.find().lean(),
      LeadModel.find().lean(),
      CallModel.find().lean(),
      FollowUpModel.find().lean(),
      NotificationModel.find().lean(),
      ActivityLogModel.find().lean(),
      TelephonyConfigModel.findOne().lean(),
    ]);

    const normalize = <T>(doc: unknown): T =>
      JSON.parse(JSON.stringify(doc)) as T;

    this.data = {
      branches: normalize(branches),
      departments: normalize(departments),
      users: normalize(users),
      leads: normalize(leads),
      calls: normalize(calls),
      followUps: normalize(followUps),
      notifications: normalize(notifications),
      activityLogs: normalize(activityLogs),
      telephonyConfig: telephonyConfig
        ? normalize(telephonyConfig)
        : buildInitialSeed().telephonyConfig,
    };
  }

  private persistLocal(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }

      const tmp = `${DATA_FILE}.tmp`;

      fs.writeFileSync(
        tmp,
        JSON.stringify(this.data, null, 2),
        "utf-8"
      );

      fs.renameSync(tmp, DATA_FILE);
    } catch (err) {
      console.error(
        "[MY CONNECT] Local store persist error:",
        err
      );
    }
  }

  get db(): DatabaseSnapshot {
    return this.data;
  }

  isMongoConnected(): boolean {
    return this.mongoConnected;
  }

  async save(): Promise<void> {
    if (!this.mongoConnected) {
      this.persistLocal();
      return;
    }

    this.persistLocal();
  }

  async syncDocument(
    collection:
      | "branch"
      | "department"
      | "user"
      | "lead"
      | "call"
      | "followUp"
      | "notification"
      | "activityLog"
      | "telephonyConfig",
    op: "upsert" | "delete",
    doc: { _id: string } & Record<string, unknown>
  ): Promise<void> {
    this.persistLocal();

    if (!this.mongoConnected) return;

    const modelMap = {
      branch: BranchModel,
      department: DepartmentModel,
      user: UserModel,
      lead: LeadModel,
      call: CallModel,
      followUp: FollowUpModel,
      notification: NotificationModel,
      activityLog: ActivityLogModel,
      telephonyConfig: TelephonyConfigModel,
    };

    // Use a common model type because each collection has a different schema.
    const Model = modelMap[collection] as mongoose.Model<any>;

    try {
      if (op === "delete") {
        await Model.deleteOne({ _id: doc._id });
      } else {
        await Model.findByIdAndUpdate(
          doc._id,
          doc,
          { upsert: true, new: true }
        );
      }
    } catch (err) {
      console.error(
        `[MY CONNECT] Mongo sync error (${collection}/${op}):`,
        (err as Error).message
      );
    }
  }

  async logActivity(
    input: Omit<ActivityLogRecord, "_id" | "createdAt">
  ): Promise<ActivityLogRecord> {
    const entry: ActivityLogRecord = {
      _id: generateObjectId(),
      ...input,
      createdAt: new Date().toISOString(),
    };

    this.data.activityLogs.unshift(entry);

    if (this.data.activityLogs.length > 300) {
      this.data.activityLogs.length = 300;
    }

    await this.syncDocument(
      "activityLog",
      "upsert",
      entry as unknown as { _id: string } & Record<string, unknown>
    );

    return entry;
  }

  async createNotification(
    input: Omit<NotificationRecord, "_id" | "isRead" | "createdAt">
  ): Promise<NotificationRecord> {
    const item: NotificationRecord = {
      _id: generateObjectId(),
      ...input,
      isRead: false,
      createdAt: new Date().toISOString(),
    };

    this.data.notifications.unshift(item);

    await this.syncDocument(
      "notification",
      "upsert",
      item as unknown as { _id: string } & Record<string, unknown>
    );

    return item;
  }
}

export const store = new DataStore();
