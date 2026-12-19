import { StatMapper } from './stat.mapper';

describe('StatMapper', () => {
    it('maps per-node cpu and memory usage', () => {
        const response = StatMapper.map({
            Stats: [],
            Nodes: [{
                Name: 'docker-swarm-01',
                CpuUsage: { Percentage: 12.5, Total: 4, Used: 0.5 },
                MemoryUsage: { Percentage: 25, Total: 16e9, Used: 4e9 }
            }, {
                Name: 'docker-local',
                CpuUsage: null,
                MemoryUsage: null
            }]
        });

        expect(response.nodes).toEqual([{
            name: 'docker-swarm-01',
            cpuUsage: { percentage: 12.5, total: 4, used: 0.5 },
            memoryUsage: { percentage: 25, total: 16e9, used: 4e9 }
        }, {
            name: 'docker-local',
            cpuUsage: { percentage: 0, total: 0, used: 0 },
            memoryUsage: { percentage: 0, total: 0, used: 0 }
        }]);
    });

    it('leaves nodes out for older responses', () => {
        expect(StatMapper.map({ Stats: [] })).toEqual({ stats: [] });
    });
});
