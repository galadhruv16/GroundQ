export {};

declare global {
  namespace Express {
    interface Request {
      accessToken?: string;
      authUser?: {
        email?: string;
        id: string;
      };
    }
  }
}
