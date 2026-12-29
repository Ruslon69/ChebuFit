// Expo Go has no native ChebuFit build number.
export function formatVersion(version: string, nativeBuild?: string | null): string {
  const build = nativeBuild?.trim();
  return build ? `${version} (${build})` : version;
}
