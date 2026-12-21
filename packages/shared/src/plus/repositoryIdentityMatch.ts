import { repositoryGroupingKeyOf, type RepositoryIdentity } from "@t3tools/contracts";

function normalizeKey(value: string): string {
  return value.trim().toLowerCase();
}

export function repositoryIdentityKeysOf(identity: RepositoryIdentity): ReadonlySet<string> {
  const keys = new Set<string>();
  keys.add(normalizeKey(identity.canonicalKey));
  if (identity.origin?.canonicalKey) {
    keys.add(normalizeKey(identity.origin.canonicalKey));
  }
  if (identity.remoteKeys) {
    for (const key of identity.remoteKeys) {
      const normalized = normalizeKey(key);
      if (normalized) keys.add(normalized);
    }
  }
  return keys;
}

export function matchProjectsByRepositoryIdentity<
  T extends { readonly repositoryIdentity?: RepositoryIdentity | null | undefined },
>(
  projects: ReadonlyArray<T>,
  target: RepositoryIdentity,
  options?: { readonly multiRemote?: boolean },
): ReadonlyArray<T> {
  const targetGroupingKey = normalizeKey(repositoryGroupingKeyOf(target));
  const exactMatches = projects.filter(
    (project) =>
      project.repositoryIdentity != null &&
      normalizeKey(repositoryGroupingKeyOf(project.repositoryIdentity)) === targetGroupingKey,
  );
  if (exactMatches.length > 0 || options?.multiRemote === false) {
    return exactMatches;
  }

  const targetKeys = repositoryIdentityKeysOf(target);
  return projects.filter((project) => {
    if (project.repositoryIdentity == null) return false;
    const candidateKeys = repositoryIdentityKeysOf(project.repositoryIdentity);
    for (const key of targetKeys) {
      if (candidateKeys.has(key)) return true;
    }
    return false;
  });
}
