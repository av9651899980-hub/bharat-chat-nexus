export type ConversationTypeFilter = "all" | "direct" | "groups";

export type ConversationCounts = Record<ConversationTypeFilter, number>;

export function filterConversations<T extends { isGroup: boolean }>(
  conversations: T[],
  filter: ConversationTypeFilter,
): T[] {
  if (filter === "direct") return conversations.filter((conversation) => !conversation.isGroup);
  if (filter === "groups") return conversations.filter((conversation) => conversation.isGroup);
  return conversations;
}

export function countConversations<T extends { isGroup: boolean }>(
  conversations: T[],
): ConversationCounts {
  return {
    all: conversations.length,
    direct: conversations.filter((conversation) => !conversation.isGroup).length,
    groups: conversations.filter((conversation) => conversation.isGroup).length,
  };
}