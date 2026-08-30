import path, { relative } from "path";
import fs from "fs/promises";
import ffmpeg from "fluent-ffmpeg";
import { config } from "../config";
import { Resolution } from "@adaptive-streaming/shared";

ffmpeg.setFfmpegPath(config.ffmpegPath);
ffmpeg.setFfprobePath(config.ffprobePath);

function resolveMediaPath(relativePath: string): string {
  const normalizedRelativePath = relativePath.replace(/^\/+/, "");
  const resolvedAbsolutePath = path.resolve(
    config.mediaRoot,
    normalizedRelativePath,
  );

  const rootPath = path.resolve(config.mediaRoot);

  // if (
  //   resolvedAbsolutePath !== rootPath &&
  //   !resolvedAbsolutePath.startsWith(`${rootPath}${path.sep}`)
  // ) {
  //   throw new Error(`Invalid media path: ${relativePath}`);
  // }

  if (
    resolvedAbsolutePath === rootPath ||
    !resolvedAbsolutePath.startsWith(`${rootPath}${path.sep}`)
  ) {
    throw new Error(`Invalid media path: ${relativePath}`);
  }

  return resolvedAbsolutePath;
}

export async function transcodeResolution(
  inputRelativePath: string,
  outputRelativePath: string,
  resolution: Resolution,
) {
  const inputPath = resolveMediaPath(inputRelativePath);
  const outputPath = resolveMediaPath(outputRelativePath);

  const variantOutput = `${outputPath}${path.sep}${resolution.label}`;

  const variantPlaylist = `${variantOutput}${path.sep}playlist.m3u8`;

  await fs.mkdir(variantOutput, { recursive: true });

  await new Promise((resolve, reject) => {
    ffmpeg(inputPath)
      .outputOptions([
        `vf scale=${resolution.width}:${resolution.height}`, // scale the video to the desired resolution
        `-b:v ${resolution.bitRate}k`, // set the video bitrate
        `-codec:v libx264`, // use the x264 video codec
        `-codec:a aac`, // use the AAC audio codec
        "-hls_time 10", // set the hls segment duration to 10 seconds
        "-hls_playlist_type vod", // set the hls playlist type to vod
        `-hls_segment_filename ${variantOutput}${path.sep}%05d.ts`,
      ])
      .output(variantPlaylist)
      .on("end", () => {
        console.log(`Transcoded ${inputPath} to ${variantPlaylist}`);
        resolve(true);
      })
      .on("error", (err) => {
        console.error(`Error transcoding ${inputPath}: ${err.message}`);
        reject(err);
      })
      .run();
  });

  return `#EXT-X-STREAM-INF:BANDWIDTH=${resolution.bitRate * 1000},RESOLUTION=${resolution.width}x${resolution.height}\N${resolution.label}/playlist.m3u8`;
}

export async function writeMasterPlaylist(
  outputRelativePath: string,
  resolutionEntries: string[],
) {
  const outputPath = resolveMediaPath(outputRelativePath);

  const writeMasterPlaylist = `${outputPath}${path.sep}master.m3u8`;

  await fs.mkdir(outputPath, { recursive: true });
  await fs.writeFile(
    writeMasterPlaylist,
    `#EXTM3U\n${resolutionEntries.join("\n")}\n`,
  );

  return `${outputRelativePath}${path.sep}master.m3u8`;
}

export async function deleteSourceFile(inputRelativePath: string) {
  const inputPath = resolveMediaPath(inputRelativePath);

  const exists = await fs
    .access(inputPath)
    .then(() => true)
    .catch(() => false);

  if (exists) {
    await fs.unlink(inputPath);
  }
}

export async function ensureOutputDirectory(outputRelativePath: string) {
  const outputPath = resolveMediaPath(outputRelativePath);
  await fs.mkdir(outputPath, { recursive: true });
}
