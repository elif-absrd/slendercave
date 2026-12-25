import { constants } from 'node:fs';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const EXPECTED_WIDTH = 1672;
const EXPECTED_HEIGHT = 941;
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export const defaultSourcePath = fileURLToPath(
  // Room artwork with the pillar beside the bean bag removed, the right wall
  // repainted and brick around the landing door. The original slender_cave.png
  // is kept; regenerate this file with `python scripts/edit-room-walls.py`.
  new URL('../assests/slender_cave-edited.png', import.meta.url),
);
export const defaultDestinationPath = fileURLToPath(
  new URL('../src/assets/scene/basement-room.png', import.meta.url),
);

const crcTable = Array.from({ length: 256 }, (_, index) => {
  let value = index;

  for (let bit = 0; bit < 8; bit += 1) {
    value = (value & 1) === 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }

  return value >>> 0;
});

function calculateCrc32(bytes) {
  let crc = 0xffffffff;

  for (const byte of bytes) {
    crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }

  return (crc ^ 0xffffffff) >>> 0;
}

export function validateScenePng(bytes) {
  if (!Buffer.isBuffer(bytes)) {
    throw new TypeError('source data is not a readable byte buffer');
  }

  if (bytes.length < PNG_SIGNATURE.length || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error('source is not a PNG file (invalid PNG signature)');
  }

  let offset = PNG_SIGNATURE.length;
  let chunkIndex = 0;
  let foundImageData = false;
  let foundEnd = false;

  while (offset < bytes.length) {
    if (bytes.length - offset < 12) {
      throw new Error(`PNG chunk at byte ${offset} is truncated`);
    }

    const dataLength = bytes.readUInt32BE(offset);
    const typeStart = offset + 4;
    const dataStart = typeStart + 4;
    const dataEnd = dataStart + dataLength;
    const chunkEnd = dataEnd + 4;

    if (chunkEnd > bytes.length) {
      throw new Error(`PNG chunk at byte ${offset} exceeds the source file length`);
    }

    const typeBytes = bytes.subarray(typeStart, dataStart);
    const type = typeBytes.toString('ascii');

    if (!/^[A-Za-z]{4}$/.test(type)) {
      throw new Error(`PNG chunk at byte ${offset} has an invalid type`);
    }

    const expectedCrc = bytes.readUInt32BE(dataEnd);
    const actualCrc = calculateCrc32(bytes.subarray(typeStart, dataEnd));

    if (actualCrc !== expectedCrc) {
      throw new Error(`PNG chunk ${type} at byte ${offset} has an invalid checksum`);
    }

    if (chunkIndex === 0) {
      if (type !== 'IHDR' || dataLength !== 13) {
        throw new Error('PNG must begin with a 13-byte IHDR chunk');
      }

      const width = bytes.readUInt32BE(dataStart);
      const height = bytes.readUInt32BE(dataStart + 4);

      if (width !== EXPECTED_WIDTH || height !== EXPECTED_HEIGHT) {
        throw new Error(
          `PNG dimensions are ${width} x ${height}; expected ${EXPECTED_WIDTH} x ${EXPECTED_HEIGHT}`,
        );
      }
    } else if (type === 'IHDR') {
      throw new Error('PNG contains more than one IHDR chunk');
    }

    if (type === 'IDAT') {
      foundImageData = true;
    }

    if (type === 'IEND') {
      if (dataLength !== 0) {
        throw new Error('PNG IEND chunk must be empty');
      }

      if (chunkEnd !== bytes.length) {
        throw new Error('PNG contains data after its IEND chunk');
      }

      foundEnd = true;
      break;
    }

    offset = chunkEnd;
    chunkIndex += 1;
  }

  if (!foundImageData) {
    throw new Error('PNG does not contain image data');
  }

  if (!foundEnd) {
    throw new Error('PNG does not contain an IEND chunk');
  }

  return Object.freeze({ width: EXPECTED_WIDTH, height: EXPECTED_HEIGHT });
}

async function readDestinationIfPresent(destinationPath) {
  try {
    return await readFile(destinationPath);
  } catch (error) {
    if (error && typeof error === 'object' && error.code === 'ENOENT') {
      return null;
    }

    throw error;
  }
}

export async function prepareSceneAsset({
  sourcePath = defaultSourcePath,
  destinationPath = defaultDestinationPath,
} = {}) {
  await access(sourcePath, constants.R_OK);
  const sourceBytes = await readFile(sourcePath);
  validateScenePng(sourceBytes);

  const destinationBytes = await readDestinationIfPresent(destinationPath);

  if (destinationBytes?.equals(sourceBytes)) {
    return Object.freeze({
      status: 'unchanged',
      sourcePath,
      destinationPath,
      bytes: sourceBytes.length,
    });
  }

  await mkdir(path.dirname(destinationPath), { recursive: true });
  await writeFile(destinationPath, sourceBytes);

  return Object.freeze({
    status: 'copied',
    sourcePath,
    destinationPath,
    bytes: sourceBytes.length,
  });
}

function formatFailure(error) {
  return error instanceof Error ? error.message : String(error);
}

async function run() {
  try {
    const result = await prepareSceneAsset();
    const action = result.status === 'copied' ? 'Copied' : 'Already prepared';
    console.log(
      `${action}: ${result.sourcePath} -> ${result.destinationPath} (${result.bytes} bytes)`,
    );
  } catch (error) {
    console.error(
      `Failed to prepare scene asset from "${defaultSourcePath}": ${formatFailure(error)}`,
    );
    process.exitCode = 1;
  }
}

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : null;

if (invokedPath === import.meta.url) {
  await run();
}
