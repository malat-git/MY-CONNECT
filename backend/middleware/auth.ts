import type { NextFunction, Request, Response } from 'express';
import { store } from '../config/store';
import type { UserRecord, UserRole } from '../types';
import { verifyAuthToken } from '../utils/security';

declare global {
  namespace Express {
    interface Request {
      user?: UserRecord;
    }
  }
}

export function sanitizeUserForClient(user: UserRecord) {
  const branch = user.branchId ? store.db.branches.find((b) => b._id === user.branchId) : null;
  const department = user.departmentId ? store.db.departments.find((d) => d._id === user.departmentId) : null;
  const teamLeader = user.teamLeaderId ? store.db.users.find((u) => u._id === user.teamLeaderId) : null;

  return {
    _id: user._id,
    name: user.name,
    employeeId: user.employeeId,
    email: user.email,
    phone: user.phone,
    role: user.role,
    branchId: user.branchId,
    branchName: branch?.name || (user.role === 'SUPER_ADMIN' ? 'Organization-Wide' : 'Unassigned'),
    branchCode: branch?.code || null,
    departmentId: user.departmentId,
    departmentName: department?.name || 'Unassigned',
    teamLeaderId: user.teamLeaderId,
    teamLeaderName: teamLeader?.name || null,
    designation: user.designation,
    extensionNumber: user.extensionNumber,
    joiningDate: user.joiningDate,
    status: user.status,
    availability: user.availability,
    createdAt: user.createdAt,
  };
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  try {
    const decoded = verifyAuthToken(token);
    const user = store.db.users.find((u) => u._id === decoded.userId);
    if (!user) {
      res.status(401).json({ error: 'User account no longer exists.' });
      return;
    }
    if (user.status !== 'Active') {
      res.status(403).json({ error: 'Account is deactivated. Contact your administrator.' });
      return;
    }
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: 'Session expired or invalid token. Please sign in again.' });
  }
}

export function requireRoles(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: `Access denied. Role ${req.user.role} is not permitted for this operation.`,
      });
      return;
    }
    next();
  };
}
