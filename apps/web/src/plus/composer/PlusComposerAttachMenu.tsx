// Adapted from t3code-enhancer's T3ComposerPlusMenu (usage-rings-ui.mjs).
import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ServerProvider } from "@t3tools/contracts/server";
import type { ThreadPullRequestLink } from "@t3tools/contracts/threadPullRequest";
import type { PullRequestContextMetadata } from "@t3tools/contracts/composerContext";
import {
  environmentContextRecord,
  threadContextRecord,
} from "@t3tools/shared/composerContextReferences";
import { composerPullRequestsFromLinks } from "@t3tools/shared/composerPullRequestMatches";
import { serializeComposerFileLink } from "@t3tools/shared/composerTrigger";
import { useGT } from "gt-react";
import { CheckIcon, PlusIcon, SearchIcon } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useComposerMenuProps } from "~/components/chat/composerEventScope";
import { buildPullRequestReferenceContext } from "~/components/pullRequest/pullRequestDetail.logic";
import { Popover, PopoverPopup, PopoverTrigger } from "~/components/ui/popover";
import {
  type ComposerThreadTarget,
  useComposerDraftStore,
  useComposerThreadDraft,
} from "~/composerDraftStore";
import { basenameOfPath } from "~/pierre-icons";
import { previewNavStatus, useThreadPreviewState } from "~/previewStateStore";
import { selectThreadRightPanelState, useRightPanelStore } from "~/rightPanelStore";
import { useVisibleThreadShells } from "~/state/entities";
import { useEnvironmentIdentities, useEnvironmentMachines } from "~/state/environments";
import { offersLinkedEnvironmentsAtom } from "~/state/peerLinks";
import { usePullRequestList } from "~/state/pullRequests";
import { useComposerPathSearch, useThreadSearch } from "~/state/queries";
import { hasComposerToken } from "./composer.logic";

interface AttachProps {
  environmentId: EnvironmentId;
  linkedEnvironments: ReadonlyMap<EnvironmentId, string>;
  gitCwd: string | null;
  activeThreadId: ThreadId | null;
  routeThreadRef: ScopedThreadRef;
  target: ComposerThreadTarget;
  pullRequestProjectId: ProjectId | null;
  threadPullRequests: ReadonlyArray<ThreadPullRequestLink> | undefined;
  skills: ServerProvider["skills"];
  onInsert: (text: string, options: { ensureLeadingBoundary: boolean; focus: boolean }) => boolean;
  onFocusComposer: () => void;
  onOpenPicker: () => void;
  openDirectory: () => void;
}

const glyphs = {
  file: ["M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z", "M14 2v4a2 2 0 0 0 2 2h4"],
  folder: [
    "M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z",
  ],
  pr: [
    "M6 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
    "M18 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
    "M6 9v12",
    "M13 6h3a2 2 0 0 1 2 2v7",
  ],
  globe: [
    "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z",
    "M2 12h20",
    "M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z",
  ],
  chat: ["M7.9 20A9 9 0 1 0 4 16.1L2 22Z"],
  paperclip: [
    "m16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551",
  ],
  server: [
    "M4 4h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z",
    "M4 14h16a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2Z",
    "M6 8h.01",
    "M6 18h.01",
  ],
  skill: [
    "M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z",
    "m3.3 7 8.7 5 8.7-5",
    "M12 22V12",
  ],
};

interface Section {
  title: string;
  items: Entry[];
  loading?: boolean;
}

interface Entry {
  key: string;
  icon: keyof typeof glyphs;
  label: string;
  hint?: string;
  tag?: string;
  attached?: boolean;
  select: (keep: boolean) => void;
}

// Like ComposerAttachInput, this must survive the mobile footer collapsing on picker blur.
export function PlusDirectoryInput({
  ref,
  onPickFiles,
}: {
  ref: React.Ref<HTMLInputElement>;
  onPickFiles: (files: File[]) => void;
}) {
  return (
    <input
      type="file"
      multiple
      hidden
      ref={ref}
      {...{ webkitdirectory: "", directory: "" }}
      onChange={(event) => {
        const files = Array.from(event.currentTarget.files ?? []);
        event.currentTarget.value = "";
        if (files.length) onPickFiles(files);
      }}
    />
  );
}

export function PlusComposerAttachMenu(props: AttachProps) {
  const gt = useGT();
  const [open, setOpen] = useState(false);
  const menuProps = useComposerMenuProps();
  const search = useRef<HTMLInputElement>(null);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label={gt`Attach files, threads, or context`}
            data-plus-composer-attach="true"
            className="inline-flex size-[30px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-transparent text-muted-foreground outline-none transition-[background-color,color,transform] duration-(--plus-attach-duration) hover:bg-black/[0.06] hover:text-foreground focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-ring active:scale-95 data-popup-open:bg-black/[0.095] data-popup-open:text-foreground dark:hover:bg-white/[0.09] dark:data-popup-open:bg-white/[0.14]"
          />
        }
      >
        <PlusIcon
          className="size-[17px] [&_path]:[vector-effect:non-scaling-stroke]"
          strokeWidth={1.65}
        />
      </PopoverTrigger>
      <PopoverPopup
        side="top"
        align="start"
        sideOffset={10}
        padding="none"
        initialFocus={search}
        aria-label={gt`Attachments menu`}
        {...menuProps}
      >
        {open && (
          <AttachPanel
            {...props}
            search={search}
            focusSearch={() => search.current?.focus()}
            close={() => setOpen(false)}
          />
        )}
      </PopoverPopup>
    </Popover>
  );
}

function AttachPanel(
  props: AttachProps & {
    search: React.RefObject<HTMLInputElement | null>;
    focusSearch: () => void;
    close: () => void;
  },
) {
  const gt = useGT();
  const {
    environmentId,
    linkedEnvironments,
    gitCwd,
    routeThreadRef,
    target,
    pullRequestProjectId,
    search,
    close,
  } = props;
  const [query, setQuery] = useState("");

  const q = query.trim();
  const lower = q.toLowerCase();
  const matches = (label: string, hint = "") => (label + " " + hint).toLowerCase().includes(lower);
  const draft = useComposerThreadDraft(target);
  const shells = useVisibleThreadShells();
  useThreadSearch([environmentId, ...linkedEnvironments.keys()], q, { titlesOnly: true });
  const files = useComposerPathSearch({ environmentId, cwd: gitCwd, query: q });
  const prs = usePullRequestList(
    pullRequestProjectId
      ? [
          {
            environmentId,
            input: {
              projectId: pullRequestProjectId,
              state: "open",
              limit: 20,
              ...(q ? { query: q } : {}),
            },
          },
        ]
      : [],
  );
  const environments = useEnvironmentIdentities();
  const machines = useEnvironmentMachines();
  const offersMachines = useAtomValue(offersLinkedEnvironmentsAtom(environmentId));
  const surfaces = useRightPanelStore(
    (state) => selectThreadRightPanelState(state.byThreadKey, routeThreadRef).surfaces,
  );
  const { sessions, desktopByTabId } = useThreadPreviewState(routeThreadRef);
  const sections: Section[] = [];
  const finish = (keep: boolean) => {
    if (keep) {
      props.focusSearch();
      return;
    }
    close();
    props.onFocusComposer();
  };
  const textEntry = (token: string, attached: boolean) => ({
    attached,
    select: (keep: boolean) => {
      if (!attached) props.onInsert(token + " ", { ensureLeadingBoundary: true, focus: false });
      finish(keep);
    },
  });
  const fileEntry = (path: string, folder: boolean, tab: boolean): Entry => {
    const name = basenameOfPath(path) || path;
    const token = "@" + path;
    return {
      key: "file:" + path,
      icon: folder ? "folder" : "file",
      label: name,
      hint: tab ? (path === name ? "" : path) : path.slice(0, Math.max(0, path.lastIndexOf("/"))),
      tag: tab ? gt({ context: "attachment menu" })`Open file` : "@",
      ...textEntry(
        token,
        hasComposerToken(draft.prompt, token) ||
          draft.prompt.includes(serializeComposerFileLink(path)),
      ),
    };
  };
  const byNumber = new Map<number, PullRequestContextMetadata & { repository: string }>();
  if (pullRequestProjectId)
    for (const pr of composerPullRequestsFromLinks(
      props.threadPullRequests ?? [],
      pullRequestProjectId,
    ))
      byNumber.set(pr.number, pr);
  for (const pr of prs.data?.entries ?? [])
    if (!byNumber.has(pr.number)) byNumber.set(pr.number, pr);
  const prEntry = (number: number, tab: boolean): Entry => {
    const pr = byNumber.get(number);
    const label = "#" + number;
    const comment = pr?.url && pr.title ? buildPullRequestReferenceContext(pr) : null;
    const existing = draft.reviewComments.find(
      (item) =>
        item.id === comment?.id ||
        (!comment &&
          item.sectionId === "pull-request:" + number &&
          item.id.startsWith("pr-reference:")),
    );
    return {
      key: "pr:" + number,
      icon: "pr",
      label,
      hint: pr?.title || pr?.repository || gt`Pull Request`,
      tag: tab ? gt`Open PR` : "PR",
      attached: !!existing,
      select: (keep) => {
        const store = useComposerDraftStore.getState();
        if (existing)
          store.setReviewComments(
            target,
            draft.reviewComments.filter((item) => item.id !== existing.id),
          );
        else if (comment) store.addReviewComment(target, comment, { insertAtCaret: false });
        else props.onInsert(label + " ", { ensureLeadingBoundary: true, focus: false });
        finish(keep);
      },
    };
  };
  const local: Entry[] = [
    {
      key: "local",
      icon: "paperclip",
      label: gt`Local files & images`,
      hint: gt`Attach code, docs, or screenshots from computer`,
      select: () => {
        close();
        props.onOpenPicker();
      },
    },
    {
      key: "folder",
      icon: "folder",
      label: gt`Local folder`,
      hint: gt`Attach all files from a directory`,
      select: () => {
        close();
        props.openDirectory();
      },
    },
  ];
  sections.push({
    title: gt`Attachments`,
    items: local.filter((item) => matches(item.label, item.hint)),
  });
  const tabs: Entry[] = [];
  for (const surface of surfaces) {
    let item: Entry | undefined;
    if (surface.kind === "file" && surface.relativePath)
      item = fileEntry(surface.relativePath, false, true);
    if (surface.kind === "pull-request") item = prEntry(surface.number, true);
    if (surface.kind === "preview" && surface.resourceId) {
      const session = sessions[surface.resourceId];
      const nav = previewNavStatus(session ?? null, desktopByTabId[surface.resourceId] ?? null);
      if (nav._tag !== "Success" || !nav.url) continue;
      const { url, title } = nav;
      const host = URL.parse(url)?.host || url;

      item = {
        key: surface.id,
        icon: "globe",
        label: title || host,
        hint: host,
        tag: gt`Browser tab`,
        ...textEntry(title ? "[" + title + "](" + url + ")" : url, draft.prompt.includes(url)),
      };
    }
    if (item && matches(item.label, item.hint)) tabs.push({ ...item, key: surface.id });
  }
  sections.push({ title: gt`Open tabs`, items: tabs });
  if (gitCwd) {
    // Path search retains the previous result during debounce. Enter must never attach a stale path.
    const current =
      files.searchedQuery === q &&
      files.searchedTarget.cwd === gitCwd &&
      files.searchedTarget.environmentId === environmentId;
    sections.push({
      title: gt`Workspace files`,
      items: current
        ? files.entries
            .slice(0, q ? 20 : 12)
            .map((entry) => fileEntry(entry.path, entry.kind === "directory", false))
        : [],
      loading: files.isPending,
    });
  }
  sections.push({
    title: gt`Pull Requests`,
    items: Array.from(byNumber.values())
      .filter((pr) => matches("#" + pr.number + " " + pr.title, pr.repository))
      .map((pr) => prEntry(pr.number, false)),
  });
  if (offersMachines)
    sections.push({
      title: gt({ context: "attachment menu" })`Environments`,
      items: environments
        .filter(
          (env) =>
            env.environmentId !== environmentId &&
            matches(env.label, machines.get(env.environmentId)),
        )
        .map((env) => {
          const record = environmentContextRecord(env.environmentId, env.label);
          const attached = draft.environmentContexts.some(
            (item) => item.environmentId === env.environmentId,
          );
          return {
            key: env.environmentId,
            icon: "server",
            label: env.label,
            tag: gt`Remote`,
            attached,
            select: (keep) => {
              const store = useComposerDraftStore.getState();
              if (attached)
                store.setEnvironmentContexts(
                  target,
                  draft.environmentContexts.filter(
                    (item) => item.environmentId !== env.environmentId,
                  ),
                );
              else store.addEnvironmentContexts(target, [record], { insertAtCaret: false });
              finish(keep);
            },
          };
        }),
    });
  sections.push({
    title: gt`Skills & plugins`,
    items: props.skills
      .filter((skill) => matches(skill.name, skill.shortDescription || skill.description))
      .map((skill) => {
        const token = "$" + skill.name;
        return {
          key: skill.path,
          icon: "skill",
          label: skill.name,
          hint: skill.shortDescription || skill.description || gt`Attach skill to this message`,
          tag: "$",
          ...textEntry(token, hasComposerToken(draft.prompt, token)),
        };
      }),
  });
  sections.push({
    title: gt({ context: "attachment menu" })`Recent threads`,
    items: shells
      .filter(
        (th) =>
          th.id !== props.activeThreadId &&
          th.archivedAt === null &&
          th.title &&
          (th.environmentId === environmentId || linkedEnvironments.has(th.environmentId)) &&
          matches(th.title, linkedEnvironments.get(th.environmentId)),
      )
      .sort(
        (a, b) => Date.parse(b.updatedAt ?? b.createdAt) - Date.parse(a.updatedAt ?? a.createdAt),
      )
      .slice(0, 40)
      .map((th) => {
        const record = threadContextRecord(
          { environmentId: th.environmentId, threadId: th.id },
          th.title,
        );
        const attached = draft.threadContexts.some(
          (item) => item.environmentId === th.environmentId && item.threadId === th.id,
        );
        return {
          key: th.environmentId + ":" + th.id,
          icon: "chat",
          label: th.title,
          tag:
            linkedEnvironments.get(th.environmentId) ||
            (th.lineage?.sideChat
              ? gt({ context: "attachment menu" })`Side chat`
              : gt({ context: "attachment menu" })`Thread`),
          attached,
          select: (keep) => {
            const store = useComposerDraftStore.getState();
            if (attached)
              store.setThreadContexts(
                target,
                draft.threadContexts.filter(
                  (item) => item.environmentId !== th.environmentId || item.threadId !== th.id,
                ),
              );
            else store.addThreadContexts(target, [record], { insertAtCaret: false });
            finish(keep);
          },
        };
      }),
  });
  const visible = sections.filter((section) => section.items.length || section.loading);
  return (
    <AttachList visible={visible} search={search} query={query} setQuery={setQuery} close={close} />
  );
}

function AttachList({
  visible,
  search,
  query,
  setQuery,
  close,
}: {
  visible: ReadonlyArray<Section>;
  search: React.RefObject<HTMLInputElement | null>;
  query: string;
  setQuery: (query: string) => void;
  close: () => void;
}) {
  const gt = useGT();
  const [active, setActive] = useState(0);
  const listId = useId();
  const list = useRef<HTMLDivElement>(null);
  const entries = visible.flatMap((section) => section.items);
  const indices = new Map(entries.map((entry, i) => [entry, i]));
  const index = Math.min(active, entries.length - 1);
  const placeholder = gt`Search files, tabs, PRs, threads, or skills...`;
  const changeQuery = (value: string) => {
    setQuery(value);
    setActive(0);
    list.current?.scrollTo(0, 0);
  };
  return (
    <div
      data-plus-attach-panel=""
      className="flex max-h-[min(440px,62dvh)] w-[min(460px,calc(100vw-32px))] flex-col text-foreground"
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || event.keyCode === 229) return;
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          if (query) changeQuery("");
          else close();
        } else if (entries.length && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
          event.preventDefault();
          event.stopPropagation();
          const next =
            (index + (event.key === "ArrowDown" ? 1 : -1) + entries.length) % entries.length;
          setActive(next);
          list.current
            ?.querySelector('[data-index="' + next + '"]')
            ?.scrollIntoView({ block: "nearest" });
        } else if (event.key === "Enter") {
          event.preventDefault();
          event.stopPropagation();
          entries[index]?.select(event.shiftKey);
        }
      }}
    >
      <div className="flex shrink-0 items-center gap-1.5 border-b border-border px-4 py-2">
        <SearchIcon className="size-3.5 shrink-0 text-muted-foreground opacity-72" />
        <input
          type="text"
          ref={search}
          role="combobox"
          aria-label={placeholder}
          aria-expanded={entries.length > 0}
          aria-controls={listId}
          aria-activedescendant={index >= 0 ? listId + "-" + index : undefined}
          aria-autocomplete="list"
          placeholder={placeholder}
          value={query}
          onChange={(event) => changeQuery(event.target.value)}
          className="h-7 min-w-0 flex-1 bg-transparent px-1 text-(length:--plus-attach-font) outline-none placeholder:text-muted-foreground/70"
        />
      </div>
      <div
        id={listId}
        ref={list}
        role="listbox"
        aria-label={gt`Attachments`}
        className="flex min-h-0 flex-col gap-px overflow-y-auto overscroll-contain p-2"
      >
        {visible.map((section) => (
          <div
            key={section.title}
            role="group"
            aria-label={section.title}
            className="group flex shrink-0 flex-col gap-px"
          >
            <div className="px-2 pt-2 pb-1 text-xs leading-4 font-medium text-muted-foreground group-first:pt-0.75">
              {section.title}
            </div>
            {!section.items.length && section.loading && (
              <div className="px-2 py-1.5 text-(length:--plus-attach-font) text-muted-foreground">{gt`Loading workspace files...`}</div>
            )}
            {section.items.map((item) => {
              const i = indices.get(item) ?? 0;

              return (
                <button
                  key={item.key}
                  id={listId + "-" + i}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={i === index}
                  data-index={i}
                  data-attached={item.attached || undefined}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={(event) => item.select(event.shiftKey)}
                  className="flex min-h-8 w-full shrink-0 cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors duration-(--plus-attach-duration) outline-none active:bg-black/[0.095] dark:active:bg-white/[0.14] aria-selected:bg-black/[0.06] dark:aria-selected:bg-white/[0.095] aria-selected:[&>span:first-child]:text-foreground"
                >
                  <span className="flex size-[18px] shrink-0 items-center justify-center text-muted-foreground">
                    <svg
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                      className="size-3.75"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.35}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      {glyphs[item.icon].map((d) => (
                        <path key={d} d={d} vectorEffect="non-scaling-stroke" />
                      ))}
                    </svg>
                  </span>
                  <span className="flex min-w-0 flex-1 items-baseline gap-2">
                    <span
                      className={
                        item.hint
                          ? "max-w-[54%] shrink-0 truncate text-(length:--plus-attach-font) leading-5 font-medium"
                          : "min-w-0 flex-1 truncate text-(length:--plus-attach-font) leading-5 font-medium"
                      }
                    >
                      {item.label}
                    </span>
                    {item.hint && (
                      <span className="min-w-0 flex-1 truncate text-xs leading-5 text-muted-foreground">
                        {item.hint}
                      </span>
                    )}
                  </span>
                  {item.attached ? (
                    <span className="flex shrink-0 items-center gap-1">
                      <span className="rounded-full bg-(--plus-attach-badge) px-1.25 py-px text-xs font-medium text-(--plus-slider-accent)">{gt(
                        { context: "attachment menu" },
                      )`Attached`}</span>
                      <CheckIcon className="size-[15px]" />
                    </span>
                  ) : (
                    item.tag && (
                      <span className="shrink-0 text-xs text-muted-foreground opacity-78">
                        {item.tag}
                      </span>
                    )
                  )}
                </button>
              );
            })}
          </div>
        ))}
        {!visible.length && (
          <div className="px-3 py-5 text-center text-xs text-muted-foreground">{gt`No matching files, threads, PRs, or skills`}</div>
        )}
      </div>
      <div className="shrink-0 truncate border-t border-border px-4 py-2 text-xs leading-4 text-muted-foreground opacity-85 select-none">{gt`↑↓ Select · Enter Attach · Shift+Enter Keep open · Esc Close`}</div>
    </div>
  );
}
