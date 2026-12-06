import { groupByType } from './group-by-type';

describe('groupByType', () => {
    it('groups items by type', () => {
        const groups = groupByType([
            { type: 'warning', message: 'a' },
            { type: 'error', message: 'b' },
            { type: 'warning', message: 'c' }
        ]);

        expect(Object.keys(groups)).toEqual(['warning', 'error']);
        const warnings = Object.entries(groups).find(([type]) => type === 'warning')?.[1] ?? [];

        expect(warnings.map((item) => item.message)).toEqual(['a', 'c']);
    });

    it('returns no groups for missing health', () => {
        expect(groupByType(null)).toEqual({});
    });
});
