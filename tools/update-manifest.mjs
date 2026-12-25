// version.json on the website: what the exe reads to find out about a new version (electron/updater.cjs;
// the Android app takes the line from it). tools/release.mjs writes it once the exe can be downloaded.
import { createHash } from 'node:crypto';
import { createReadStream, statSync } from 'node:fs';

export async function exeInfo(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return { size: statSync(file).size, sha256: hash.digest('hex') };
}

export const exeUrl = (repo, version) => `https://github.com/${repo}/releases/download/v${version}/Slamline.exe`;

export const makeManifest = (repo, version, line, { size, sha256 }) => ({ version, line, exe: { url: exeUrl(repo, version), size, sha256 } });

// is the exe on the GitHub release (its API answer) the file on this PC? What is wrong, or null
export function assetProblem(release, { size, sha256 }) {
  const a = (release.assets || []).find((x) => x.name === 'Slamline.exe');
  if (release.draft) return 'the GitHub release is still a draft';
  if (!a) return 'the GitHub release has no Slamline.exe';
  if (a.state && a.state !== 'uploaded') return `the upload of Slamline.exe is not finished (${a.state})`;
  if (a.size !== size || (a.digest && a.digest !== `sha256:${sha256}`)) return 'the Slamline.exe on the GitHub release is not release/Slamline.exe';
  return null;
}
