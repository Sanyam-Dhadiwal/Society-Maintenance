export enum UserRole {
  RESIDENT = 'resident',
  ADMIN = 'admin',
  PENDING = 'pending',
}

export interface User {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  role: UserRole;
}
