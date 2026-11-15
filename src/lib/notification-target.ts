export type NotificationLink = {
  type: string;
  entity_id: string | null;
  actor_id: string | null;
};

export function notificationTarget(n: NotificationLink) {
  if (n.type === "direct_message") return n.actor_id ? { k: "chat" as const, userId: n.actor_id } : null;
  if (!n.entity_id) return null;
  if (n.type === "group_message") return { k: "group" as const, id: n.entity_id };
  if (n.type === "freestyle_like" || n.type === "freestyle_comment") {
    const split = n.entity_id.indexOf("|");
    if (split < 1 || split === n.entity_id.length - 1) return null;
    return { k: "post-feed" as const, author: n.entity_id.slice(0, split), postId: n.entity_id.slice(split + 1) };
  }
  if (n.type === "beatroom_invite") return { k: "invite" as const, id: n.entity_id };
  if (n.type === "new_follower" || n.type === "new_buddy" || n.type === "invite_declined") return { k: "user" as const, name: n.entity_id };
  return { k: "beat" as const, id: n.entity_id };
}

export function notificationGo(n: NotificationLink): string {
  const target = notificationTarget(n);
  if (!target) return "notifs";
  if (target.k === "chat") return `chat:${target.userId}`;
  if (target.k === "group") return `group:${target.id}`;
  if (target.k === "post-feed") return `post:${target.author}|${target.postId}`;
  if (target.k === "user") return `user:${target.name}`;
  return `${target.k}:${target.id}`;
}

export function parseNotificationGo(go: string) {
  const [k, ...rest] = go.split(":");
  const v = rest.join(":");
  if (k === "chat" && v) return { k: "chat" as const, userId: v };
  if (k === "post" && v.includes("|")) {
    const split = v.indexOf("|");
    return { k: "post-feed" as const, author: v.slice(0, split), postId: v.slice(split + 1) };
  }
  if (k === "group" && v) return { k: "group" as const, id: v };
  if (k === "invite") return { k: "invite" as const, id: v };
  if (k === "user") return { k: "user" as const, name: v };
  if (k === "beat") return { k: "beat" as const, id: v };
  return { k: "notifs" as const };
}