import React, { useState, useRef, useEffect } from 'react';
import { Send, Sparkles, Network, RotateCcw, Loader2 } from 'lucide-react';
import { createGeminiClient, createChatSession } from '../services/geminiService';
import { queryProteinInteractions, previewTable, listTables } from '../services/sqliteService';
import { ChatMessage, CytoscapeElement } from '../types';
import { Chat, type PartListUnion } from '@google/genai';
import ReactMarkdown from 'react-markdown';

interface InputAreaProps {
  inputValue: string;
  setInputValue: (value: string) => void;
  handleSend: () => void;
  handleKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  isLoading: boolean;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  onOpenCanvas?: () => void;
}

const InputArea: React.FC<InputAreaProps> = ({ 
  inputValue, 
  setInputValue, 
  handleSend, 
  handleKeyDown, 
  isLoading, 
  textareaRef,
  onOpenCanvas
}) => (
    <div className="relative w-full">
        <div className="relative flex items-end gap-2 bg-white rounded-[2rem] shadow-lg border border-gray-200 px-4 py-3 focus-within:ring-2 focus-within:ring-orange-100 focus-within:border-orange-300 transition-all">
            
            {/* Network Canvas Tool Button */}
            <button 
                onClick={onOpenCanvas}
                className="mb-1.5 p-2 text-gray-400 hover:text-orange-600 hover:bg-orange-50 rounded-full transition-colors"
                title="Open Network Canvas"
            >
                <Network size={20} />
            </button>

            <textarea
                ref={textareaRef}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask anything..."
                rows={1}
                className="flex-1 bg-transparent border-none focus:ring-0 text-gray-700 placeholder-gray-400 text-base md:text-lg resize-none py-2 max-h-[150px] overflow-y-auto outline-none ml-1"
                disabled={isLoading}
            />
            
            <div className="flex items-center gap-1 mb-0.5">
                <button
                    onClick={handleSend}
                    disabled={isLoading || !inputValue.trim()}
                    className={`p-2 rounded-full transition-all duration-200 flex items-center justify-center
                    ${isLoading || !inputValue.trim() 
                        ? 'text-gray-300 bg-gray-100 cursor-not-allowed' 
                        : 'text-white bg-black hover:bg-gray-800 shadow-sm'
                    }`}
                >
                    {isLoading ? <Loader2 size={20} className="animate-spin" /> : <Send size={20} />}
                </button>
            </div>
        </div>
    </div>
);

interface ChatInterfaceProps {
    onOpenCanvas?: () => void;
    onUpdateGraph?: (elements: CytoscapeElement[]) => void;
    onCloseCanvas?: () => void;
}

const ChatInterface: React.FC<ChatInterfaceProps> = ({ onOpenCanvas, onUpdateGraph, onCloseCanvas }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  
  const chatSessionRef = useRef<Chat | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const tableListRef = useRef<string[] | null>(null);
  const tableListLoadedRef = useRef(false);
  
  const logTokenUsage = async (msgs: ChatMessage[]) => {
    try {
      const client = createGeminiClient();
      const contents = msgs
        .filter(m => m.text && m.text.trim().length > 0)
        .map(m => ({
          role: m.role,
          parts: [{ text: m.text }]
        }));
      const res = await client.models.countTokens({
        model: 'gemini-2.5-flash',
        contents
      });
      console.log('[Gemini][Tokens]', res);
    } catch (err) {
      console.error('[Gemini][Tokens][Error]', err);
    }
  };

  // Initialize Chat Session
  useEffect(() => {
    if (!chatSessionRef.current) {
      const client = createGeminiClient();
      chatSessionRef.current = createChatSession(client);
    }
  }, []);

  // Scroll to bottom on new message
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    if (hasStarted) {
        scrollToBottom();
    }
  }, [messages, hasStarted]);

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 120)}px`;
    }
  }, [inputValue]);

  const handleReset = () => {
    setMessages([]);
    setInputValue('');
    setHasStarted(false);
    setIsLoading(false);
    // Also clear and close the visualization canvas
    if (onUpdateGraph) onUpdateGraph([]);
    if (onCloseCanvas) onCloseCanvas();
    
    const client = createGeminiClient();
    chatSessionRef.current = createChatSession(client);
  };

  const handleSend = async () => {
    if (!inputValue.trim() || !chatSessionRef.current || isLoading) return;

    const userText = inputValue.trim();
    setInputValue('');
    setIsLoading(true);
    
    if (!hasStarted) setHasStarted(true);

    // One-time table list cache
    if (!tableListLoadedRef.current) {
      tableListLoadedRef.current = true;
      try {
        const tables = await listTables();
        tableListRef.current = tables;
        console.log('[Gemini][TableList][Cached]', tables);
      } catch (err) {
        console.error('[Gemini][TableList][Error]', err);
      }
    }

    // Add user message
    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      text: userText
    };

    setMessages(prev => [...prev, userMsg]);

    try {
      const botMsgId = (Date.now() + 1).toString();
      setMessages(prev => [...prev, {
        id: botMsgId,
        role: 'model',
        text: '',
        isStreaming: true
      }]);

      // Initial request
      const tableHint = tableListRef.current && tableListRef.current.length
        ? `TABLE_HINTS: ${tableListRef.current.join(', ')}`
        : null;
      const initialMessage: PartListUnion = tableHint
        ? [{ text: userText }, { text: tableHint }]
        : { text: userText };

      console.log('[Gemini][Request] user message:', userText, 'tableHint:', tableHint);
      let currentStream = await chatSessionRef.current.sendMessageStream({ message: initialMessage });
      let accumulatedText = '';

      // Agent Loop: Continue processing as long as tools are being called
      while (true) {
          let functionCallsToProcess: any[] = [];
          
          // Consume the stream (Model's response + potential tool calls)
          for await (const chunk of currentStream) {
            console.log('[Gemini][StreamChunk]', JSON.stringify(chunk));
            // Safely iterate through parts to handle mixed content (text + function calls)
            const parts = chunk.candidates?.[0]?.content?.parts || [];
            let chunkHasText = false;

            for (const part of parts) {
                if (part.text) {
                    accumulatedText += part.text;
                    chunkHasText = true;
                }
                if (part.functionCall) {
                    functionCallsToProcess.push(part.functionCall);
                }
            }

            if (chunkHasText) {
                setMessages(prev => prev.map(msg => 
                    msg.id === botMsgId 
                    ? { ...msg, text: accumulatedText }
                    : msg
                ));
            }
          }

          // If no tools were called in this turn, break the loop (Model is done)
          if (functionCallsToProcess.length === 0) {
              break;
          }

          // Execute Tools
          const functionResponseParts = [];
          for (const call of functionCallsToProcess) {
            let functionResponseResult = {};

            // TOOL 1: Fetch Data
            if (call.name === 'fetchInteractionPartners') {
                const args = call.args as any;
                try {
                    console.log('[Gemini][Tool] fetchInteractionPartners args:', args);
                    const proteinData = await queryProteinInteractions(args.proteinName, {
                      tableName: args.tableName,
                      sourceColumn: args.sourceColumn,
                      targetColumn: args.targetColumn,
                      interactionColumn: args.interactionColumn,
                      scoreColumn: args.scoreColumn,
                      typeColumn: args.typeColumn,
                      limit: args.limit
                    });
                    console.log('[Gemini][Tool] fetchInteractionPartners result:', proteinData);
                    functionResponseResult = {
                        result: proteinData ? JSON.stringify(proteinData) : "No data found for this protein."
                    };
                } catch (err: any) {
                    console.error("DB query error", err);
                    functionResponseResult = { error: err?.message || 'Database query failed' };
                }
            }
            
            // TOOL 2: Render Graph
            else if (call.name === 'renderNetworkGraph') {
                const args = call.args as any;
                console.log('[Gemini][Tool] renderNetworkGraph args:', args);
                if (onUpdateGraph && args.elements) {
                    onUpdateGraph(args.elements);
                }
                if (onOpenCanvas) {
                    onOpenCanvas();
                }
                
                functionResponseResult = { result: 'Canvas updated and opened.' };
            }
            
            // TOOL 3: Inspect Table Preview
            else if (call.name === 'inspectTablePreview') {
                const args = call.args as any;
                try {
                    console.log('[Gemini][Tool] inspectTablePreview args:', args);
                    const preview = await previewTable(args.tableName, args.limit);
                    console.log('[Gemini][Tool] inspectTablePreview result:', preview);
                    functionResponseResult = { result: JSON.stringify(preview) };
                } catch (err: any) {
                    console.error("Table preview error", err);
                    functionResponseResult = { error: err?.message || 'Unable to preview table' };
                }
            }
            
            // TOOL 4: List Tables
            else if (call.name === 'listTables') {
                try {
                    console.log('[Gemini][Tool] listTables');
                    const tables = await listTables();
                    console.log('[Gemini][Tool] listTables result:', tables);
                    functionResponseResult = { result: JSON.stringify(tables) };
                } catch (err: any) {
                    console.error("List tables error", err);
                    functionResponseResult = { error: err?.message || 'Unable to list tables' };
                }
            }

            functionResponseParts.push({
                functionResponse: {
                    name: call.name,
                    response: functionResponseResult,
                    id: call.id 
                }
            });
          }

          // Send tool results back to Gemini and get the next stream (recurse)
          console.log('[Gemini][FunctionResponses]', JSON.stringify(functionResponseParts));
          currentStream = await chatSessionRef.current.sendMessageStream({ message: functionResponseParts });
      }

      // Finalize message state
      setMessages(prev => {
        const updated = prev.map(msg => 
          msg.id === botMsgId 
            ? { ...msg, isStreaming: false }
            : msg
        );
        // Fire and forget token logging for the full conversation
        logTokenUsage(updated);
        return updated;
      });

    } catch (error) {
      console.error("Error sending message:", error);
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        role: 'model',
        text: "I apologize, but I encountered an error processing your request. Please try again."
      }]);
    } finally {
      setIsLoading(false);
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full w-full relative overflow-hidden">
      
      {/* Reset Button - Minimized to Icon (Moved to Top Left) */}
      <div className={`absolute top-4 left-6 z-30 transition-opacity duration-500 ${hasStarted ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
        <button 
          onClick={handleReset}
          className="p-2.5 text-gray-500 bg-white/50 backdrop-blur-sm hover:bg-white hover:text-orange-600 hover:shadow-sm rounded-full transition-all group"
          title="Start New Chat"
        >
          <RotateCcw size={20} className="group-hover:-rotate-180 transition-transform duration-500" />
        </button>
      </div>

      {/* Messages Scroll Area */}
      <div className={`flex-1 overflow-y-auto w-full pb-40 pt-6 px-4 scroll-smooth z-10 transition-opacity duration-700 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] ${hasStarted ? 'opacity-100' : 'opacity-0'}`}>
          <div className="max-w-3xl mx-auto space-y-8">
              {messages.map((msg) => (
                <div 
                    key={msg.id} 
                    className={`flex w-full ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                    {/* Message Content */}
                    <div className={`flex max-w-[90%] md:max-w-[85%] gap-4 ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                        
                        {/* Avatar */}
                        {msg.role === 'model' && (
                            <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-0.5 bg-gradient-to-br from-orange-100 to-white border border-orange-100 shadow-sm">
                                <Sparkles size={16} className="text-orange-500" />
                            </div>
                        )}

                        {/* Bubble / Text */}
                        <div 
                            className={`text-[15px] leading-relaxed
                            ${msg.role === 'user' 
                                ? 'bg-[#f0f4f9] text-gray-800 px-5 py-3.5 rounded-[20px] rounded-tr-md' 
                                : 'bg-transparent text-gray-800 w-full pl-0'
                            }`}
                        >
                            <div className="font-normal overflow-hidden">
                                <div className="prose prose-sm max-w-none prose-stone prose-p:text-gray-800 prose-headings:text-gray-900 prose-strong:text-gray-900 prose-ul:list-disc prose-ol:list-decimal prose-pre:bg-gray-100 prose-pre:text-gray-800">
                                    <ReactMarkdown>
                                        {msg.text}
                                    </ReactMarkdown>
                                </div>
                                {msg.isStreaming && (
                                    <span className="inline-block w-1.5 h-4 ml-1 align-middle bg-orange-400 animate-pulse"></span>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
              ))}
              <div ref={messagesEndRef} />
          </div>
      </div>

      {/* Input Area Wrapper - Animates from center to bottom */}
      <div className={`absolute bottom-0 left-0 w-full z-20 px-4 pb-6 pt-12 bg-gradient-to-t from-na-bg via-na-bg to-transparent transition-transform duration-700 ease-in-out ${hasStarted ? 'translate-y-0' : '-translate-y-[40vh]'}`}>
           <div className="max-w-3xl mx-auto">
               <InputArea 
                  inputValue={inputValue}
                  setInputValue={setInputValue}
                  handleSend={handleSend}
                  handleKeyDown={handleKeyDown}
                  isLoading={isLoading}
                  textareaRef={textareaRef}
                  onOpenCanvas={onOpenCanvas}
               />

               <div className={`flex flex-wrap justify-center gap-3 overflow-hidden transition-all duration-700 ease-in-out ${hasStarted ? 'max-h-0 opacity-0 translate-y-4 pointer-events-none mt-0' : 'max-h-[200px] opacity-100 translate-y-0 mt-4'}`}>
                  {[
                    "What are the interaction partners of CCL21?",
                    "Visualize the interaction network of Wnt3a"
                  ].map((text, i) => (
                    <button 
                      key={i}
                      onClick={() => setInputValue(text)}
                      className="bg-white text-gray-700 px-5 py-3 rounded-[2rem] border border-gray-200 hover:text-orange-600 hover:border-orange-200 transition-all text-sm font-medium"
                    >
                      {text}
                    </button>
                  ))}
               </div>

               <div className={`text-center mt-3 transition-opacity duration-700 ${hasStarted ? 'opacity-100' : 'opacity-0'}`}>
                  <p className="text-[10px] text-gray-400">AI can make mistakes. Please review generated information.</p>
               </div>
           </div>
      </div>

    </div>
  );
};

export default ChatInterface;
