// todo: add error middleware and graceful error handling
import { Request, Response } from "express";
import {
  createVideoRecordService,
  getVideoByVideoIdService,
  listVideosService,
} from "../services/video.service";
import { getOutputRelativePath, getUploadRelativePath } from "../lib/media";
import { startVideoProcessingWorkflow } from "../lib/temporal";

export async function listVideoController(req: Request, res: Response) {
  try {
    const videos = await listVideosService();

    res.status(200).json({
      success: true,
      data: videos.map((video) => ({
        videoId: video.videoId,
        originalFileName: video.originalFileName,
        processingStatus: video.processingStatus,
        createdAt: video.createdAt,
        streamUrl:
          video.processingStatus === "completed"
            ? `/media/output/${video.videoId}/master.m3u8`
            : null,
      })),
    });
  } catch (err) {
    console.error(err);
    return res
      .status(500)
      .json({ message: "Internal Server Error", success: false });
  }
}

export async function uploadVideoController(req: Request, res: Response) {
  if (!req.file) {
    return res
      .status(400)
      .json({ message: "No file uploaded", success: false });
  }

  const videoId = String(Date.now());
  const inputRelativePath = getUploadRelativePath(req.file.path);
  const outputRelativePath = getOutputRelativePath(videoId);

  try {
    await createVideoRecordService(videoId, req.file.originalname);

    const workflowId = await startVideoProcessingWorkflow(
      videoId,
      inputRelativePath,
      outputRelativePath,
    );

    return res.status(200).json({
      data: {
        videoId,
        workflowId,
      },
      success: true,
      message: "Video Processing Started",
    });
  } catch (err) {
    console.error(err);
    return res
      .status(500)
      .json({ message: "Internal Server Error", success: false });
  }
}

export async function getVideoStatusController(req: Request, res: Response) {
  const videoId = req.params.videoId;
  if (!videoId) {
    return res
      .status(400)
      .json({ message: "Video ID is required", success: false });
  }
  try {
    const video = await getVideoByVideoIdService(videoId as string);

    if (!video) {
      return res
        .status(404)
        .json({ message: "Video not found", success: false });
    }

    res.status(200).json({
      success: true,
      data: {
        videoId: video.videoId,
        originalFileName: video.originalFileName,
        processingStatus: video.processingStatus,
        createdAt: video.createdAt,
        streamUrl:
          video.processingStatus === "completed"
            ? `/media/output/${video.videoId}/master.m3u8`
            : null,
      },
    });
  } catch (err) {
    console.error(err);
    return res
      .status(500)
      .json({ message: "Internal Server Error", success: false });
  }
}
