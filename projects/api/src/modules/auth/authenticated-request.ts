import type { Request } from 'express';
import type { User } from '../../database/entities/index.js';

export interface AuthenticatedRequest extends Request {
  user?: User;
}
