import { proxyActivities } from "@temporalio/workflow";
import type * as activities from "../activities";
import { ProcessVideoInput, RESOLUTIONS } from "@adaptive-streaming/shared";

const {
  transcodeResolution,
  writeMasterPlaylist,
  deleteSourceFile,
  updateVideoStatus,
  ensureOutputDirectory,
} = proxyActivities<typeof activities>({
  startToCloseTimeout: "1 hour", // todo: control via environment variable
  retry: {
    maximumAttempts: 3,
  },
});

export async function processVideoWorkflow(input: ProcessVideoInput) {
  const { inputRelativePath, outputRelativePath, videoId } = input;
  try {
    await updateVideoStatus(input.videoId, "processing");

    await ensureOutputDirectory(outputRelativePath);

    const resolutionEntries = await Promise.all(
      RESOLUTIONS.map((resolution) =>
        transcodeResolution(inputRelativePath, outputRelativePath, resolution),
      ),
    ); // todo: handle each resolution with separate worker

    const masterPlaylistRelativePath = await writeMasterPlaylist(
      outputRelativePath,
      resolutionEntries,
    );

    await deleteSourceFile(inputRelativePath);

    await updateVideoStatus(videoId, "completed");

    return {
      videoId,
      masterPlaylistRelativePath,
    };
  } catch (error) {
    await updateVideoStatus(videoId, "failed");
    throw error;
  }
}
