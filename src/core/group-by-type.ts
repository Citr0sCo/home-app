/** Groups items by their `type`, keeping the order each type first appears in. */
export const groupByType = <T extends { type: string }>(items: Array<T> | null | undefined): Record<string, Array<T>> => {
    const groups: Record<string, Array<T>> = {};

    for (const item of items ?? []) {
        (groups[item.type] ??= []).push(item);
    }

    return groups;
};
