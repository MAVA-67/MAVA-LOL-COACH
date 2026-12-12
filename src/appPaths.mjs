import path from 'node:path';

export function getAppDataRoot() {
  return process.env.MAVA_DATA_DIR
    ? path.resolve(process.env.MAVA_DATA_DIR)
    : process.cwd();
}

export function getCacheDir(...subpaths) {
  return path.join(getAppDataRoot(), '.cache', ...subpaths);
}

export function getEnvFilePath() {
  return process.env.MAVA_ENV_PATH
    ? path.resolve(process.env.MAVA_ENV_PATH)
    : path.join(getAppDataRoot(), '.env');
}
