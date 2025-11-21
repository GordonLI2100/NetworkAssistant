import { GoogleGenAI, Chat, FunctionDeclaration, Type } from "@google/genai";

// Initialize the client
export const createGeminiClient = () => {
  return new GoogleGenAI({ apiKey: process.env.API_KEY });
};

// TOOL 1: Search Database
const fetchInteractionPartnersTool: FunctionDeclaration = {
    name: "fetchInteractionPartners",
    description: "Searches the database for interaction partners of a specific gene or protein. Returns a list of interacting partners and interaction types.",
    parameters: {
        type: Type.OBJECT,
        properties: {
            proteinName: {
                type: Type.STRING,
                description: "The name of the gene or protein to search for (e.g., 'Hes1', 'TP53')."
            },
            tableName: {
                type: Type.STRING,
                description: "Optional override for the SQLite table name if the dataset uses a non-default table."
            },
            sourceColumn: {
                type: Type.STRING,
                description: "Column name containing the source/primary entity."
            },
            targetColumn: {
                type: Type.STRING,
                description: "Column name containing the partner entity."
            },
            interactionColumn: {
                type: Type.STRING,
                description: "Column name describing the interaction type."
            },
            scoreColumn: {
                type: Type.STRING,
                description: "Column name containing scores/confidence."
            },
            typeColumn: {
                type: Type.STRING,
                description: "Column name describing the node type."
            },
            limit: {
                type: Type.INTEGER,
                description: "Maximum rows to return (bounded)."
            }
        },
        required: ["proteinName"]
    }
};

// TOOL 2: Inspect table list
const listTablesTool: FunctionDeclaration = {
    name: "listTables",
    description: "Lists available tables in the SQLite database so the model can choose which one to inspect/query.",
    parameters: { type: Type.OBJECT, properties: {} }
};

// TOOL 2: Inspect table preview
const inspectTablePreviewTool: FunctionDeclaration = {
    name: "inspectTablePreview",
    description: "Reads the column names and first few rows from a SQLite table to understand its schema before querying.",
    parameters: {
        type: Type.OBJECT,
        properties: {
            tableName: {
                type: Type.STRING,
                description: "Table to inspect; omit to use the default configured table."
            },
            limit: {
                type: Type.INTEGER,
                description: "Number of rows to preview (defaults to a small number)."
            }
        }
    }
};

// TOOL 3: Render Graph
const renderNetworkGraphTool: FunctionDeclaration = {
    name: "renderNetworkGraph",
    description: "Renders a visualization of the network graph in the side panel. Call this AFTER fetching data if the user wants to see the network.",
    parameters: {
        type: Type.OBJECT,
        properties: {
            elements: {
                type: Type.ARRAY,
                description: "A list of nodes and edges in Cytoscape JSON format.",
                items: {
                    type: Type.OBJECT,
                    properties: {
                        group: { type: Type.STRING, enum: ["nodes", "edges"] },
                        data: {
                            type: Type.OBJECT,
                            properties: {
                                id: { type: Type.STRING },
                                source: { type: Type.STRING },
                                target: { type: Type.STRING },
                                label: { type: Type.STRING },
                                type: { type: Type.STRING }
                            }
                        }
                    }
                }
            }
        },
        required: ["elements"]
    }
};

export const createChatSession = (client: GoogleGenAI): Chat => {
  return client.chats.create({
    model: 'gemini-2.5-flash',
    config: {
        systemInstruction: `You are an expert systems biologist assistant within NetworkAnalyst.

        WORKFLOW:
        1. If unsure which table to use, call 'listTables'. Then call 'inspectTablePreview' to read column names and sample rows. Infer which columns correspond to source/target/interaction/score/type.
        2. When querying interactions (e.g. "interaction partners of protein X"), call 'fetchInteractionPartners' and pass explicit column mappings (sourceColumn, targetColumn, interactionColumn, scoreColumn, typeColumn) based on the preview.
        3. Based on the data returned, answer the user's question textually.
        4. THEN, ask if they want to visualize this network.
        5. OR, if they explicitly asked to "visualize" or "show the graph" initially, call 'fetchInteractionPartners' AND THEN immediately call 'renderNetworkGraph' with the data constructed from the fetch result.

        GRAPH CONSTRUCTION RULES:
        - When calling 'renderNetworkGraph', you must construct the 'elements' array.
        - Create a central node for the query protein.
        - Create nodes for all partners.
        - Create edges connecting the central node to partners.
        - Use 'type' in node data: 'protein' (default) or 'transcription_factor' if known.

        RESPONSE STYLE:
        - Be academic but concise.
        - When 'renderNetworkGraph' is called, your text response MUST start with "Opening Network Canvas..." followed by a brief description of what is being shown.`,
        thinkingConfig: { thinkingBudget: 0 },
        tools: [{ functionDeclarations: [listTablesTool, inspectTablePreviewTool, fetchInteractionPartnersTool, renderNetworkGraphTool] }]
    }
  });
};
