"use client";

import {
  BadgeCheck,
  BarChart2,
  Bookmark,
  EyeOff,
  Flag,
  Heart,
  Image as ImageIcon,
  Mail,
  MessageCircle,
  Pin,
  Play,
  Repeat2,
  Send,
  Share2,
  ThumbsUp,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

import type { LabCondition, LiveBlock } from "../../../api";
import { decisionKey, type DecisionOption } from "../../../model/blocks-state";
import { useKit } from "./runtime";

type Skin = "instagram" | "tiktok" | "x" | "facebook";
type Media = {
  kind?: "none" | "image" | "video" | "carousel";
  url?: string;
  label?: string;
  color?: string;
  duration?: string;
};
type Stats = {
  likes?: string;
  comments?: string;
  shares?: string;
  views?: string;
};
type Action = "reply" | "hide" | "delete" | "pin" | "report" | "dm" | "ignore";
type ModerationOption = DecisionOption & { action?: Action };
type Comment = {
  id: string;
  author: string;
  handle?: string;
  text: string;
  at?: string;
  likes?: string;
  tone?: "neutral" | "positive" | "negative" | "question";
  prompt?: string;
  options?: ModerationOption[];
  visible_when?: LabCondition[];
};
type Post = {
  id: string;
  author?: string;
  handle?: string;
  avatar_url?: string;
  verified?: boolean;
  at?: string;
  text?: string;
  media?: Media;
  stats?: Stats;
  sponsored?: boolean;
  draft?: boolean;
  prompt?: string;
  options?: DecisionOption[];
  comments?: Comment[];
  visible_when?: LabCondition[];
};
type Account = {
  name: string;
  handle?: string;
  avatar_url?: string;
  verified?: boolean;
  followers?: string;
  bio?: string;
};

const SLOTS = ["purple", "teal", "coral", "sky", "pink", "yellow"];
const ACTION: Record<Action, { label: string; icon: LucideIcon }> = {
  reply: { label: "رد علني", icon: MessageCircle },
  hide: { label: "إخفاء", icon: EyeOff },
  delete: { label: "حذف", icon: Trash2 },
  pin: { label: "تثبيت", icon: Pin },
  report: { label: "إبلاغ", icon: Flag },
  dm: { label: "رسالة خاصة", icon: Mail },
  ignore: { label: "تجاهل", icon: EyeOff },
};
const TINT = "bg-[color-mix(in_oklab,var(--text)_6%,transparent)]";

function Avatar({
  name,
  url,
  size = "md",
}: {
  name?: string;
  url?: string;
  size?: "sm" | "md" | "lg";
}) {
  const dimension =
    size === "lg"
      ? "size-14 text-lg"
      : size === "sm"
        ? "size-7 text-[11px]"
        : "size-9 text-sm";
  if (url)
    return (
      <img
        src={url}
        alt=""
        className={cn("shrink-0 rounded-full object-cover", dimension)}
      />
    );
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center rounded-full font-bold text-fg",
        TINT,
        dimension,
      )}
    >
      {(name ?? "؟").trim().slice(0, 1)}
    </span>
  );
}

function Verified({ on }: { on?: boolean }) {
  return on ? (
    <BadgeCheck aria-label="موثّق" className="size-4 shrink-0 text-sky" />
  ) : null;
}

function MediaView({ media, skin }: { media?: Media; skin: Skin }) {
  if (!media || !media.kind || media.kind === "none") return null;
  const slot = Math.max(0, SLOTS.indexOf(media.color ?? "purple"));
  const ratio =
    skin === "tiktok"
      ? "aspect-[9/14]"
      : skin === "instagram"
        ? "aspect-square"
        : "aspect-video";
  return (
    <div
      className={cn(
        "relative grid w-full place-items-center overflow-hidden",
        ratio,
        skin === "x" ? "rounded-2xl border border-line" : "",
      )}
      style={{
        background: `linear-gradient(135deg, var(--chart-${slot + 1}), color-mix(in oklab, var(--chart-${slot + 1}) 35%, #111))`,
      }}
    >
      {media.url ? (
        <img
          src={media.url}
          alt={media.label ?? ""}
          className="absolute inset-0 size-full object-cover"
        />
      ) : null}
      {!media.url ? (
        <span className="flex max-w-[80%] flex-col items-center gap-2 text-center text-sm font-semibold text-white drop-shadow">
          {media.kind === "video" ? (
            <Play aria-hidden className="size-10 fill-white" />
          ) : (
            <ImageIcon aria-hidden className="size-8" />
          )}
          {media.label}
        </span>
      ) : null}
      {media.kind === "video" && media.duration ? (
        <span className="absolute top-2 end-2 rounded bg-black/60 px-1.5 py-0.5 text-[11px] text-white tabular-nums">
          {media.duration}
        </span>
      ) : null}
      {media.kind === "carousel" ? (
        <span aria-hidden className="absolute bottom-2 flex gap-1">
          {[0, 1, 2].map((dot) => (
            <span
              key={dot}
              className={cn(
                "size-1.5 rounded-full",
                dot ? "bg-white/50" : "bg-white",
              )}
            />
          ))}
        </span>
      ) : null}
    </div>
  );
}

function Stat({
  icon: Icon,
  value,
  label,
}: {
  icon: LucideIcon;
  value?: string;
  label: string;
}) {
  return (
    <span
      className="inline-flex items-center gap-1 text-xs text-fg-muted"
      title={label}
    >
      <Icon aria-hidden className="size-[18px]" />
      {value ? <span className="tabular-nums">{value}</span> : null}
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** One comment: the text, then either the moderation choices or what the learner did. */
function CommentView({
  block,
  comment,
  account,
  skin,
}: {
  block: LiveBlock;
  comment: Comment;
  account: Account;
  skin: Skin;
}) {
  const kit = useKit();
  const key = decisionKey(block.id, comment.id);
  const chosenId = kit.state.choices[key];
  const options = comment.options ?? [];
  const chosen = options.find((option) => option.id === chosenId);
  const action = chosen?.action ?? (chosen ? "reply" : undefined);
  const removed = action === "delete" || action === "hide";
  const bubble = skin === "facebook" ? cn("rounded-2xl px-3 py-2", TINT) : "";
  return (
    <li className="flex flex-col gap-2">
      <div className={cn("flex gap-2", removed ? "opacity-50" : "")}>
        <Avatar name={comment.author} size="sm" />
        <div className="min-w-0 flex-1">
          <div className={bubble}>
            <span className="text-[13px] font-semibold">
              {skin === "facebook"
                ? comment.author
                : comment.handle || comment.author}
            </span>
            {action === "pin" ? (
              <span className="ms-2 inline-flex items-center gap-1 text-[11px] text-fg-muted">
                <Pin aria-hidden className="size-3" />
                مثبّت
              </span>
            ) : null}
            <p
              className={cn(
                "m-0 text-sm leading-6 break-words",
                action === "delete" ? "line-through" : "",
              )}
            >
              {kit.text(comment.text)}
            </p>
          </div>
          <span className="mt-0.5 flex gap-3 text-[11px] text-fg-muted">
            {comment.at ? <span>{comment.at}</span> : null}
            {comment.likes ? (
              <span className="tabular-nums">{comment.likes} إعجاب</span>
            ) : null}
            {action === "hide" ? <span>مخفي عن العامة</span> : null}
            {action === "delete" ? <span>حُذف التعليق</span> : null}
            {action === "report" ? <span>تم الإبلاغ</span> : null}
            {action === "dm" ? <span>أُرسلت رسالة خاصة</span> : null}
          </span>
        </div>
      </div>
      {chosen?.reply && action !== "delete" ? (
        <div className="ms-9 flex gap-2">
          <Avatar name={account.name} url={account.avatar_url} size="sm" />
          <div
            className={cn(
              "min-w-0 flex-1",
              skin === "facebook" ? cn("rounded-2xl px-3 py-2", TINT) : "",
            )}
          >
            <span className="inline-flex items-center gap-1 text-[13px] font-semibold">
              {skin === "facebook"
                ? account.name
                : account.handle || account.name}
              <Verified on={account.verified} />
            </span>
            <p className="m-0 text-sm leading-6 break-words">
              {kit.text(chosen.reply)}
            </p>
            <span className="text-[11px] text-fg-muted">
              {action === "dm" ? "رسالة خاصة · الآن" : "الآن"}
            </span>
          </div>
        </div>
      ) : null}
      {options.length && !chosen ? (
        <div className="ms-9 rounded-photo border border-accent/50 bg-accent/5 p-3">
          <span className="mb-2 block text-xs font-semibold">
            {kit.text(comment.prompt) || "كيف تتعامل مع هذا التعليق؟"}
          </span>
          <div className="flex flex-col gap-2">
            {options.map((option) => {
              const meta = ACTION[option.action ?? "reply"] ?? ACTION.reply;
              const Icon = meta.icon;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() =>
                    kit.decide(block, key, option, Boolean(option.next_page))
                  }
                  className="flex items-start gap-2 rounded-photo border border-line bg-surface p-2.5 text-start text-sm leading-6 text-fg transition-colors hover:border-accent"
                >
                  <Icon
                    aria-hidden
                    className="mt-1 size-4 shrink-0 text-fg-muted"
                  />
                  <span className="min-w-0">
                    <span className="block">{kit.text(option.label)}</span>
                    {option.reply ? (
                      <span className="block text-xs text-fg-muted">
                        «{kit.text(option.reply)}»
                      </span>
                    ) : null}
                  </span>
                  <span className="ms-auto shrink-0 rounded-full border border-line px-2 text-[11px] text-fg-muted">
                    {meta.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </li>
  );
}

/** A draft post: the learner picks which wording goes out; the pick becomes the published text. */
function DraftChooser({ block, post }: { block: LiveBlock; post: Post }) {
  const kit = useKit();
  const key = decisionKey(block.id, post.id);
  return (
    <div className="flex flex-col gap-2 p-3">
      <span className="text-xs font-semibold">
        {kit.text(post.prompt) || "اختر صيغة المنشور قبل النشر"}
      </span>
      {(post.options ?? []).map((option) => (
        <button
          key={option.id}
          type="button"
          onClick={() =>
            kit.decide(block, key, option, Boolean(option.next_page))
          }
          className="rounded-photo border border-line bg-surface p-3 text-start text-sm leading-6 text-fg transition-colors hover:border-accent"
        >
          <strong className="block text-[13px]">
            {kit.text(option.label)}
          </strong>
          {option.text ? (
            <span className="mt-1 block whitespace-pre-line text-fg-muted">
              {kit.text(option.text)}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

function PostView({
  block,
  post,
  account,
  skin,
}: {
  block: LiveBlock;
  post: Post;
  account: Account;
  skin: Skin;
}) {
  const kit = useKit();
  const key = decisionKey(block.id, post.id);
  const chosen = (post.options ?? []).find(
    (option) => option.id === kit.state.choices[key],
  );
  const pendingDraft = Boolean(post.options?.length) && !chosen;
  const body = chosen?.text ?? post.text ?? "";
  const author = post.author || account.name;
  const handle = post.handle || account.handle || "";
  const verified =
    post.verified ?? (author === account.name ? account.verified : false);
  const stats = post.stats ?? {};
  const comments = (post.comments ?? []).filter((comment) =>
    kit.visible(comment.visible_when),
  );
  const published = chosen && post.draft;

  const header = (
    <div className="flex items-center gap-2">
      <Avatar
        name={author}
        url={
          post.avatar_url ||
          (author === account.name ? account.avatar_url : undefined)
        }
      />
      <div className="min-w-0 leading-5">
        <span className="flex items-center gap-1 text-sm font-semibold">
          <span className="truncate">
            {skin === "x" || skin === "facebook" ? author : handle || author}
          </span>
          <Verified on={verified} />
          {skin === "x" && handle ? (
            <span
              className="truncate text-xs font-normal text-fg-muted"
              dir="ltr"
            >
              @{handle}
            </span>
          ) : null}
        </span>
        <span className="block text-xs text-fg-muted">
          {pendingDraft ? "مسودة — لم تُنشر" : published ? "الآن" : post.at}
          {post.sponsored ? " · ممول" : ""}
          {skin === "facebook" && !pendingDraft ? " · عام" : ""}
        </span>
      </div>
    </div>
  );

  const text = body ? (
    <p className="m-0 text-sm leading-7 whitespace-pre-line break-words">
      {kit.text(body)}
    </p>
  ) : null;
  const commentList = comments.length ? (
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {comments.map((comment) => (
        <CommentView
          key={comment.id}
          block={block}
          comment={comment}
          account={account}
          skin={skin}
        />
      ))}
    </ul>
  ) : null;

  if (skin === "tiktok" && pendingDraft) {
    return (
      <article className="overflow-hidden rounded-panel border border-line bg-surface">
        <div className="p-3">{header}</div>
        <DraftChooser block={block} post={post} />
      </article>
    );
  }

  if (skin === "tiktok") {
    return (
      <article className="overflow-hidden rounded-panel border border-line bg-surface">
        <div className="relative bg-black">
          <MediaView
            media={
              post.media?.kind && post.media.kind !== "none"
                ? post.media
                : { kind: "video", label: "" }
            }
            skin={skin}
          />
          {
            <>
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 pe-14 text-white">
                <span className="flex items-center gap-1 text-sm font-semibold">
                  @{handle || author}
                  <Verified on={verified} />
                </span>
                {body ? (
                  <p className="m-0 mt-1 text-[13px] leading-6 whitespace-pre-line">
                    {kit.text(body)}
                  </p>
                ) : null}
              </div>
              <div className="absolute end-2 bottom-16 flex flex-col items-center gap-4 text-white [&_span]:text-white">
                <Stat icon={Heart} value={stats.likes} label="إعجابات" />
                <Stat
                  icon={MessageCircle}
                  value={stats.comments}
                  label="تعليقات"
                />
                <Stat icon={Bookmark} value={stats.views} label="حفظ" />
                <Stat icon={Share2} value={stats.shares} label="مشاركات" />
              </div>
            </>
          }
        </div>
        {commentList ? (
          <div className="border-t border-line p-3">
            <span className="mb-2 block text-xs font-semibold">
              التعليقات {stats.comments ? `(${stats.comments})` : ""}
            </span>
            {commentList}
          </div>
        ) : null}
      </article>
    );
  }

  if (skin === "x") {
    return (
      <article className="flex flex-col gap-2 border-b border-line p-4 last:border-b-0">
        {header}
        {pendingDraft ? <DraftChooser block={block} post={post} /> : text}
        {!pendingDraft ? <MediaView media={post.media} skin={skin} /> : null}
        {!pendingDraft ? (
          <div className="flex max-w-md justify-between pt-1">
            <Stat icon={MessageCircle} value={stats.comments} label="ردود" />
            <Stat icon={Repeat2} value={stats.shares} label="إعادة نشر" />
            <Stat icon={Heart} value={stats.likes} label="إعجابات" />
            <Stat icon={BarChart2} value={stats.views} label="مشاهدات" />
          </div>
        ) : null}
        {commentList ? (
          <div className="border-t border-line pt-3">{commentList}</div>
        ) : null}
      </article>
    );
  }

  if (skin === "facebook") {
    return (
      <article className="overflow-hidden rounded-panel border border-line bg-surface">
        <div className="flex flex-col gap-2 p-3">
          {header}
          {pendingDraft ? <DraftChooser block={block} post={post} /> : text}
        </div>
        {!pendingDraft ? <MediaView media={post.media} skin={skin} /> : null}
        {!pendingDraft ? (
          <>
            <div className="flex items-center justify-between px-3 py-2 text-xs text-fg-muted">
              <span className="inline-flex items-center gap-1">
                <ThumbsUp aria-hidden className="size-3.5" />
                {stats.likes ?? "0"}
              </span>
              <span>
                {stats.comments ? `${stats.comments} تعليق` : ""}
                {stats.shares ? ` · ${stats.shares} مشاركة` : ""}
              </span>
            </div>
            <div className="mx-3 grid grid-cols-3 border-y border-line py-1 text-center text-[13px] text-fg-muted">
              <span className="inline-flex items-center justify-center gap-1">
                <ThumbsUp aria-hidden className="size-4" />
                أعجبني
              </span>
              <span className="inline-flex items-center justify-center gap-1">
                <MessageCircle aria-hidden className="size-4" />
                تعليق
              </span>
              <span className="inline-flex items-center justify-center gap-1">
                <Share2 aria-hidden className="size-4" />
                مشاركة
              </span>
            </div>
          </>
        ) : null}
        {commentList ? <div className="p-3">{commentList}</div> : null}
      </article>
    );
  }

  // instagram
  return (
    <article className="overflow-hidden rounded-panel border border-line bg-surface">
      <div className="p-3">{header}</div>
      {pendingDraft ? (
        <DraftChooser block={block} post={post} />
      ) : (
        <MediaView media={post.media} skin={skin} />
      )}
      {!pendingDraft ? (
        <div className="flex flex-col gap-2 p-3">
          <div className="flex items-center gap-4">
            <Stat icon={Heart} label="إعجاب" />
            <Stat icon={MessageCircle} label="تعليق" />
            <Stat icon={Send} label="مشاركة" />
            <span className="ms-auto">
              <Stat icon={Bookmark} label="حفظ" />
            </span>
          </div>
          {stats.likes ? (
            <strong className="text-sm tabular-nums">
              {stats.likes} إعجاب
            </strong>
          ) : null}
          {body ? (
            <p className="m-0 text-sm leading-7 whitespace-pre-line break-words">
              <strong className="me-1">{handle || author}</strong>
              {kit.text(body)}
            </p>
          ) : null}
          {stats.comments ? (
            <span className="text-xs text-fg-muted">
              عرض كل التعليقات ({stats.comments})
            </span>
          ) : null}
          {commentList}
        </div>
      ) : null}
    </article>
  );
}

function ProfileHeader({ account, skin }: { account: Account; skin: Skin }) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 border-b border-line p-4",
        skin === "tiktok" ? "flex-col text-center" : "",
      )}
    >
      <Avatar name={account.name} url={account.avatar_url} size="lg" />
      <div className="min-w-0">
        <span
          className={cn(
            "flex items-center gap-1 font-bold",
            skin === "tiktok" ? "justify-center" : "",
          )}
        >
          {account.name}
          <Verified on={account.verified} />
        </span>
        {account.handle ? (
          <span className="block text-xs text-fg-muted" dir="ltr">
            @{account.handle}
          </span>
        ) : null}
        {account.bio ? (
          <span className="mt-1 block text-xs leading-5 text-fg-muted">
            {account.bio}
          </span>
        ) : null}
      </div>
      {account.followers ? (
        <span
          className={cn(
            "text-center text-xs text-fg-muted",
            skin === "tiktok" ? "" : "ms-auto",
          )}
        >
          <strong className="block text-base text-fg tabular-nums">
            {account.followers}
          </strong>
          متابع
        </span>
      ) : null}
    </div>
  );
}

const SKIN_LABEL: Record<Skin, string> = {
  instagram: "إنستغرام",
  tiktok: "تيك توك",
  x: "X",
  facebook: "فيسبوك",
};

/**
 * A social feed with four skins (generic look, no platform logos). Draft posts and comments with
 * options are decision points (`<block>__<post|comment>`); the server scores them.
 */
export function SocialBlock({ block }: { block: LiveBlock }): ReactNode {
  const kit = useKit();
  const props = block.props;
  const skin = (
    ["instagram", "tiktok", "x", "facebook"].includes(String(props.skin))
      ? props.skin
      : "instagram"
  ) as Skin;
  const account = (props.account as Account | undefined) ?? { name: "الحساب" };
  const posts = ((props.posts as Post[] | undefined) ?? []).filter((post) =>
    kit.visible(post.visible_when),
  );
  const narrow = skin === "instagram" || skin === "tiktok";
  return (
    <section className="flex flex-col gap-3 text-fg">
      {kit.text(props.title) || kit.text(props.prompt) ? (
        <div>
          {kit.text(props.title) ? (
            <strong className="block text-sm">{kit.text(props.title)}</strong>
          ) : null}
          {kit.text(props.prompt) ? (
            <p className="m-0 text-sm leading-7 text-fg-muted">
              {kit.text(props.prompt)}
            </p>
          ) : null}
        </div>
      ) : null}
      <div
        className={cn(
          "mx-auto w-full overflow-hidden rounded-panel border border-line bg-surface",
          narrow ? "max-w-md" : "max-w-xl",
        )}
      >
        <div
          className={cn(
            "flex items-center justify-between px-4 py-2 text-xs font-semibold text-fg-muted",
            TINT,
          )}
        >
          <span>{SKIN_LABEL[skin]}</span>
          <span dir="ltr">{account.handle ? `@${account.handle}` : ""}</span>
        </div>
        <ProfileHeader account={account} skin={skin} />
        <div className={cn("flex flex-col", skin === "x" ? "" : "gap-4 p-3")}>
          {posts.map((post) => (
            <PostView
              key={post.id}
              block={block}
              post={post}
              account={account}
              skin={skin}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
