
// Mock Database for Protein-Protein Interactions

interface Interaction {
    partner: string;
    type: string;
    score: number; // Confidence score
}

interface ProteinData {
    id: string;
    type: 'protein' | 'transcription_factor' | 'gene';
    interactions: Interaction[];
}

const MOCK_DB: Record<string, ProteinData> = {
    'hes1': {
        id: 'Hes1',
        type: 'transcription_factor',
        interactions: [
            { partner: 'TLE1', type: 'physical', score: 0.95 },
            { partner: 'JAK2', type: 'phosphorylation', score: 0.82 },
            { partner: 'NOTCH1', type: 'regulation', score: 0.91 },
            { partner: 'RUNX2', type: 'repression', score: 0.78 },
            { partner: 'STAT3', type: 'physical', score: 0.85 }
        ]
    },
    'tp53': {
        id: 'TP53',
        type: 'transcription_factor',
        interactions: [
            { partner: 'MDM2', type: 'ubiquitination', score: 0.99 },
            { partner: 'BRCA1', type: 'physical', score: 0.88 },
            { partner: 'PTEN', type: 'regulation', score: 0.75 },
            { partner: 'CDKN1A', type: 'activation', score: 0.92 },
            { partner: 'ATM', type: 'phosphorylation', score: 0.89 }
        ]
    },
    'egfr': {
        id: 'EGFR',
        type: 'protein',
        interactions: [
            { partner: 'GRB2', type: 'physical', score: 0.96 },
            { partner: 'KRAS', type: 'activation', score: 0.90 },
            { partner: 'STAT3', type: 'phosphorylation', score: 0.85 },
            { partner: 'CBL', type: 'ubiquitination', score: 0.88 },
            { partner: 'AKT1', type: 'signaling', score: 0.81 }
        ]
    }
};

// Normalize keys to lowercase for searching
export const searchProteinInteractions = (query: string) => {
    const key = query.toLowerCase().trim();
    
    // Direct match
    if (MOCK_DB[key]) {
        return MOCK_DB[key];
    }

    // Fuzzy/Partial match (simple)
    const foundKey = Object.keys(MOCK_DB).find(k => k.includes(key) || key.includes(k));
    if (foundKey) {
        return MOCK_DB[foundKey];
    }

    return null;
};
