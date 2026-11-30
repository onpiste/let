import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync
} from "node:fs";
import { posix, resolve } from "node:path";

import glob from "fast-glob";
import { AsyncZipDeflate, Zip } from "fflate";

// Creates the build directory if it doesn't exist
function ensureBuildDirectoryExists(buildDirectory: string): void {
  if (!existsSync(buildDirectory)) {
    mkdirSync(buildDirectory, { recursive: true });
  }
}

// Logs the package size and duration
function logPackageSize(size: number, startTime: number): void {}

// Handles file streaming and zipping
function streamFileToZip(
  absPath: string,
  relPath: string,
  zip: Zip,
  onAbort: () => void,
  onError: (error: Error) => void
): void {
  const data = new AsyncZipDeflate(relPath, { level: 9 });
  zip.add(data);

  createReadStream(absPath)
    .on("data", (chunk: string | Buffer) => {
      // If the chunk is a string, convert it to a Buffer
      const bufferChunk =
        typeof chunk === "string" ? Buffer.from(chunk) : chunk;
      data.push(bufferChunk, false);
    })
    .on("end", () => data.push(new Uint8Array(0), true))
    .on("error", (error) => {
      onAbort();
      onError(error);
    });
}

// Zips the bundle
export const zipBundle = async (
  {
    distDirectory,
    buildDirectory,
    archiveName
  }: {
    distDirectory: string;
    buildDirectory: string;
    archiveName: string;
  },
  withMaps = false
): Promise<void> => {
  ensureBuildDirectoryExists(buildDirectory);

  const zipFilePath = resolve(buildDirectory, archiveName);
  const output = createWriteStream(zipFilePath);

  const fileList = await glob(
    [
      "**/*", // Pick all nested files
      ...(!withMaps ? ["!**/(*.js.map|*.css.map)"] : []) // Exclude source maps conditionally
    ],
    {
      cwd: distDirectory,
      onlyFiles: true
    }
  );

  return new Promise<void>((pResolve, pReject) => {
    let aborted = false;
    let totalSize = 0;
    const timer = Date.now();
    const zip = new Zip(
      (err: Error | null, data: Uint8Array, final: boolean) => {
        if (err) {
          pReject(err);
        } else {
          totalSize += data.length;
          output.write(data);
          if (final) {
            logPackageSize(totalSize, timer);
            output.end();
            pResolve();
          }
        }
      }
    );

    // Handle file read streams
    for (const file of fileList) {
      if (aborted) {
        return;
      }

      const absPath = resolve(distDirectory, file);
      const absPosixPath = posix.resolve(distDirectory, file);
      const relPosixPath = posix.relative(distDirectory, absPosixPath);
      streamFileToZip(
        absPath,
        relPosixPath,
        zip,
        () => {
          aborted = true;
          zip.terminate();
        },
        (error) => pReject(`Error reading file ${absPath}: ${error.message}`)
      );
    }

    zip.end();
  });
};

// Main execution
const YYYYMMDD = new Date().toISOString().slice(0, 10).replace(/-/g, "");
const HHmmss = new Date().toISOString().slice(11, 19).replace(/:/g, "");
const fileName = `extension-${YYYYMMDD}-${HHmmss}`;

const __dirname = new URL(".", import.meta.url).pathname;

// package the root dist file
zipBundle({
  distDirectory: resolve(__dirname, "../dist"),
  buildDirectory: resolve(__dirname, "../dist-zip"),
  archiveName: process.env.__FIREFOX__ ? `${fileName}.xpi` : `${fileName}.zip`
});
