import { IStatModel } from '../stats-service/types/stat-model.type';
import { IContainerUsage, IContainerUsageResponse } from './types/container-usage.type';

export class ContainerUsageMapper {

    public static map(response: any): IContainerUsageResponse {
        return {
            isConfigured: response?.IsConfigured === true,
            containers: (response?.Containers ?? []).map((container: any): IContainerUsage => ({
                name: container.Name,
                stack: container.Stack ?? null,
                nodes: container.Nodes ?? [],
                replicas: container.Replicas ?? 1,
                cpuPercentage: container.CpuPercentage ?? null,
                memoryUsed: container.MemoryUsed ?? 0,
                memoryTotal: container.MemoryTotal ?? 0,
                memoryPercentage: container.MemoryPercentage ?? 0
            })),
            hosts: (response?.Hosts ?? []).map((host: any) => ({
                address: host.Address,
                nodeName: host.NodeName ?? null,
                isReachable: host.IsReachable === true,
                containerCount: host.ContainerCount ?? 0,
                error: host.Error ?? null
            }))
        };
    }

    /** The shape link cards already read their usage from. */
    public static toStatModels(containers: Array<IContainerUsage>): Array<IStatModel> {
        return containers.map((container) => ({
            name: container.name,
            nodes: container.nodes,
            stack: container.stack,
            cpuUsage: { percentage: container.cpuPercentage ?? 0, total: 0, used: 0 },
            memoryUsage: { percentage: container.memoryPercentage, total: container.memoryTotal, used: container.memoryUsed },
            diskUsage: { percentage: 0, total: 0, used: 0 }
        }));
    }
}
