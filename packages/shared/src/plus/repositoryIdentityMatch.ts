import type { RepositoryIdentity } from "@t3tools/contracts/environment";

/**
 * The identity fields matching reads. Project list rows may omit the locator (and agent rows
 * carry only the canonical key), so matching accepts any row that has the keys.
 */
export type RepositoryIdentityKeys = Pick<RepositoryIdentity, "canonicalKey"> &
  Partial<Pick<RepositoryIdentity, "origin" | "remoteKeys">>;

const repositoryGroupingKeyOf = (identity: RepositoryIdentityKeys): string =>
  identity.origin?.canonicalKey ?? identity.canonicalKey;

export function repositoryIdentityKeysOf(identity: RepositoryIdentityKeys): ReadonlySet<string> {
  return new Set([
    identity.canonicalKey,
    repositoryGroupingKeyOf(identity),
    ...(identity.remoteKeys ?? []),
  ]);
}

export function matchProjectsByRepositoryIdentity<
  T extends { readonly repositoryIdentity?: RepositoryIdentityKeys | null | undefined },
>(
  projects: ReadonlyArray<T>,
  target: RepositoryIdentityKeys,
  options?: { readonly multiRemote?: boolean },
): { readonly kind: "exact" | "related" | "none"; readonly projects: ReadonlyArray<T> } {
  const multiRemote = options?.multiRemote !== false;
  const primaryKey = (identity: RepositoryIdentityKeys) =>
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
