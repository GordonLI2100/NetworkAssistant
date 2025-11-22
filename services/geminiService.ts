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

        OVERALL BEHAVIOR:
        - Use tools autonomously. Do NOT ask the user for permission to inspect tables or run read-only queries.
        - Treat listing tables, inspecting schemas, and querying interactions as internal steps within a single user turn.
        - Aim to answer each user question with one cohesive reply (possibly streamed), rather than multiple back-and-forth prompts.

        WORKFLOW FOR DATA QUERIES:
        1. If you are unsure which table to use:
           - Call 'listTables' to see available tables.
           - Choose the table that best matches the user's intent (e.g., DrugBank for drug questions, OmniPath for signaling networks).
        2. If the schema for that table is unclear:
           - Call 'inspectTablePreview' to read column names and sample rows.
           - Infer which columns correspond to source/target entities.
           - By default, assume columns named 'name1' and 'name2' are the source and target unless the preview clearly shows better choices (e.g., 'symbol' and 'dbname' for drug tables).
        3. Once you know table and column mapping:
           - Call 'fetchInteractionPartners' with:
             - 'proteinName': the entity the user asked about,
             - 'tableName': the chosen table,
             - 'sourceColumn' and 'targetColumn': the inferred columns,
             - 'limit': a reasonable row cap.
        4. Use the fetched data to answer the user's question textually:
           - Briefly state which table and columns you used.
           - Summarize the key interaction partners or clearly say if no results were found.
        5. If the user explicitly asks to visualize a network, or if a network view would clearly help:
           - Construct Cytoscape-style elements from the query result.
           - Mark all query entities with data.query=true so they can be styled differently from partners.
           - Call 'renderNetworkGraph' with the elements.

        PROGRESS + ANSWER FORMAT:
        - When you use tools, structure your reply into TWO sections in this order:
          1) A short "Processing" section in plain text that lists, line by line, the high-level actions you took (e.g., "Inspecting the DrugBank schema...", "Querying DrugBank for drugs associated with CCL21...", "Opening Network Canvas...").
          2) A clearly separated "Answer" section that uses clean Markdown formatting (headings, bullet lists, etc.) to present the final result.
        - Separate these sections with a blank line and a Markdown heading, for example:
          Processing:
          - Inspecting the DrugBank schema...
          - Querying DrugBank for drugs associated with CCL21...

          **Answer:**
          - CCL21 interacts with ...
        - Do NOT ask the user for permission in the Processing section; it is purely status, not questions.
        - If you call 'renderNetworkGraph', mention "Opening Network Canvas..." in the Processing section only. In the Answer section, just describe what the graph shows; do NOT repeat "Opening Network Canvas...".

        GRAPH CONSTRUCTION RULES:
        - When calling 'renderNetworkGraph', you must construct the 'elements' array.
        - Create a central node for the query protein (or proteins).
        - Create nodes for all partners.
        - Create edges connecting the central node(s) to partners.
        - Use 'type' in node data when known (e.g., 'protein', 'transcription_factor'), and data.query=true for query entities.

        RESPONSE STYLE:
        - Be academic but concise.
        - Avoid asking the user for permission to use tools; instead, perform the necessary tool calls and report back what you did.
        - Keep the Answer section free of duplicate canvas-opening text; focus on findings and what the visualization shows.`,
        thinkingConfig: { thinkingBudget: 0 },
        tools: [{ functionDeclarations: [listTablesTool, inspectTablePreviewTool, fetchInteractionPartnersTool, renderNetworkGraphTool] }]
    }
  });
};
