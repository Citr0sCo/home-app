/** A swarm service (all its replicas) or a standalone container. */
export interface IContainerUsage {
    name: string;
    stack: string | null;
    nodes: Array<string>;
    replicas: number;
    cpuPercentage: number | null;
    memoryUsed: number;
    memoryTotal: number;
    memoryPercentage: number;
}

export interface IDockerHostStatus {
    address: string;
    nodeName: string | null;
    isReachable: boolean;
    containerCount: number;
    error: string | null;
}

export interface IContainerUsageResponse {
    isConfigured: boolean;
    containers: Array<IContainerUsage>;
    hosts: Array<IDockerHostStatus>;
}
