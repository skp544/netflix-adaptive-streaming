import { Router } from "express";
import {
  getVideoStatusController,
  listVideoController,
  uploadVideoController,
} from "../controllers/video.controller";
import { uploadMiddleware } from "../middlewares/upload.middleware";

const videoRouter = Router();

videoRouter.get("/", listVideoController);
videoRouter.post("/", uploadMiddleware.single("file"), uploadVideoController);
videoRouter.get("/:videoId", getVideoStatusController);

export default videoRouter;
