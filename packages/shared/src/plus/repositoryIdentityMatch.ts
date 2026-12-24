import { repositoryGroupingKeyOf, type RepositoryIdentity } from "@t3tools/contracts";

export function repositoryIdentityKeysOf(identity: RepositoryIdentity): ReadonlySet<string> {
  return new Set([
    identity.canonicalKey,
    repositoryGroupingKeyOf(identity),
    ...(identity.remoteKeys ?? []),
  ]);
}

export function matchProjectsByRepositoryIdentity<
  T extends { readonly repositoryIdentity?: RepositoryIdentity | null | undefined },
>(
  projects: ReadonlyArray<T>,
  target: RepositoryIdentity,
  options?: { readonly multiRemote?: boolean },
): { readonly kind: "exact" | "related" | "none"; readonly projects: ReadonlyArray<T> } {
  const multiRemote = options?.multiRemote !== false;
  const primaryKey = (identity: RepositoryIdentity) =>
    multiRemote ? repositoryGroupingKeyOf(identity) : identity.canonicalKey;
  const targetKey = primaryKey(target);
  const exact = projects.filter(
    ({ repositoryIdentity }) =>
      repositoryIdentity != null && primaryKey(repositoryIdentity) === targetKey,
  );
  if (exact.length > 0) return { kind: "exact", projects: exact };

  if (multiRemote) {
    // A shared upstream can identify two different forks. Offer related checkouts; never pick one.
    const targetKeys = repositoryIdentityKeysOf(target);
    const related = projects.filter(({ repositoryIdentity }) => {
      if (repositoryIdentity == null) return false;
      for (const key of repositoryIdentityKeysOf(repositoryIdentity)) {
        if (targetKeys.has(key)) return true;
      }
      return false;
    });
    if (related.length > 0) return { kind: "related", projects: related };
  }
  return { kind: "none", projects: [] };
}
