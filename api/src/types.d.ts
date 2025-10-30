declare const __dirname: string;
declare const process: any;
declare var require: any;
declare const module: any;

declare namespace Express {
  interface User {
    id: number;
    username: string;
    role: string;
    departmentKey?: string | null;
    fullName?: string | null;
    email?: string | null;
    phone?: string | null;
    avatarUrl?: string | null;
  }

  interface Request {
    user?: User;
  }
}
