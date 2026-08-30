import {
  createVideoRecord,
  getVideoByVideoId,
  listVideos,
} from "../repository/video.repository";

export async function listVideosService() {
  const videos = await listVideos();

  return videos;
}

export async function createVideoRecordService(
  videoId: string,
  originalFileName: string,
) {
  await createVideoRecord(videoId, originalFileName);
}

export async function getVideoByVideoIdService(videoId: string) {
  return await getVideoByVideoId(videoId);
}
