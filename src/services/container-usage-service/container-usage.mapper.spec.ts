import { ContainerUsageMapper } from './container-usage.mapper';

describe('ContainerUsageMapper', () => {
    const response = {
        IsConfigured: true,
        Containers: [{
            Name: 'sonarr_sonarr',
            Stack: 'sonarr',
            Nodes: ['docker-swarm-02'],
            Replicas: 1,
            CpuPercentage: 3.2,
            MemoryUsed: 412 * 1048576,
            MemoryTotal: 16 * 1073741824,
            MemoryPercentage: 2.5
        }, {
            Name: 'qbittorrent',
            Stack: null,
            Nodes: ['docker-local'],
            Replicas: 1,
            CpuPercentage: null,
            MemoryUsed: 0,
            MemoryTotal: 0,
            MemoryPercentage: 0
        }],
        Hosts: [
            { Address: 'http://192.168.1.244:2375', NodeName: 'docker-swarm-01', IsReachable: true, ContainerCount: 43, Error: null },
            { Address: 'http://192.168.1.200:2375', NodeName: null, IsReachable: false, ContainerCount: 0, Error: 'Connection refused' }
        ]
    };

    it('maps the API response', () => {
        const usage = ContainerUsageMapper.map(response);

        expect(usage.isConfigured).toBe(true);
        expect(usage.containers[0]).toEqual({
            name: 'sonarr_sonarr',
            stack: 'sonarr',
            nodes: ['docker-swarm-02'],
            replicas: 1,
            cpuPercentage: 3.2,
            memoryUsed: 412 * 1048576,
            memoryTotal: 16 * 1073741824,
            memoryPercentage: 2.5
        });
        expect(usage.hosts[1]).toEqual({
            address: 'http://192.168.1.200:2375',
            nodeName: null,
            isReachable: false,
            containerCount: 0,
            error: 'Connection refused'
        });
    });

    it('treats a missing response as not configured', () => {
        expect(ContainerUsageMapper.map(null)).toEqual({ isConfigured: false, containers: [], hosts: [] });
    });

    it('turns containers into the usage link cards read', () => {
        const [sonarr, qbittorrent] = ContainerUsageMapper.toStatModels(ContainerUsageMapper.map(response).containers);

        expect(sonarr.name).toBe('sonarr_sonarr');
        expect(sonarr.nodes).toEqual(['docker-swarm-02']);
        expect(sonarr.cpuUsage.percentage).toBe(3.2);
        expect(sonarr.memoryUsage).toEqual({ percentage: 2.5, total: 16 * 1073741824, used: 412 * 1048576 });
        expect(qbittorrent.cpuUsage.percentage).toBe(0);
    });
});
