// Fix: Import React to resolve namespace error
import React from 'react';

export interface ChatMessage {
    id: string;
    role: 'user' | 'model';
    text: string;
    isStreaming?: boolean;
}

export interface NavigationItem {
    label: string;
    icon?: React.ReactNode;
    href: string;
}

// Cytoscape Types
export interface CytoscapeNodeData {
    id: string;
    label: string;
    type?: 'gene' | 'protein' | 'metabolite' | 'transcription_factor';
    [key: string]: any;
}

export interface CytoscapeEdgeData {
    id: string;
    source: string;
    target: string;
    interaction?: string;
    [key: string]: any;
}

export interface CytoscapeElement {
    data: CytoscapeNodeData | CytoscapeEdgeData;
    group?: 'nodes' | 'edges';
}
