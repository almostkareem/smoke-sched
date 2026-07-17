import { Request, Response, NextFunction } from "express";
import { serverConfig } from "./config";

export function requireApiToken(req: Request, res: Response, next: NextFunction): void {
  if (!serverConfig.apiToken) {
    next();
    return;
  }

  const header = req.header("authorization") ?? "";
  const [scheme, token] = header.split(" ");
  if (scheme === "Bearer" && token === serverConfig.apiToken) {
    next();
    return;
  }

  res.status(401).json({ error: "Unauthorized" });
}
