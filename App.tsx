import React, { useState } from 'react';
import Header from './components/Header';
import Footer from './components/Footer';
import ChatInterface from './components/ChatInterface';
import NetworkCanvas from './components/NetworkCanvas';
import { CytoscapeElement } from './types';

const App: React.FC = () => {
  const [isCanvasOpen, setIsCanvasOpen] = useState(false);
  const [graphElements, setGraphElements] = useState<CytoscapeElement[]>([]);

  return (
    <div className="flex flex-col h-full w-full">
      <Header 
        isCanvasOpen={isCanvasOpen} 
        onToggleCanvas={() => setIsCanvasOpen(!isCanvasOpen)} 
      />
      
      <main className="flex-1 flex overflow-hidden relative bg-na-bg">
        {/* Decorative background */}
        <div className="absolute inset-0 opacity-5 pointer-events-none z-0" 
             style={{ 
                 backgroundImage: 'radial-gradient(#a0aec0 1px, transparent 1px)', 
                 backgroundSize: '24px 24px' 
             }}>
        </div>
        
        {/* Chat Area - Resizes when canvas opens */}
        <div className={`flex-1 flex flex-col min-w-0 transition-all duration-500 ease-in-out relative z-0 ${isCanvasOpen ? 'w-1/2' : 'w-full'}`}>
           <ChatInterface 
                onOpenCanvas={() => setIsCanvasOpen(true)} 
                onUpdateGraph={setGraphElements}
           />
        </div>

        {/* Canvas Area - Slides in */}
        <div className={`transition-all duration-500 ease-in-out overflow-hidden relative z-10 flex flex-col
            ${isCanvasOpen ? 'w-full md:w-[55%] lg:w-[50%] translate-x-0 opacity-100' : 'w-0 translate-x-full opacity-0'}
        `}>
             <div className="h-full w-[100vw] md:w-full">
                <NetworkCanvas 
                    onClose={() => setIsCanvasOpen(false)} 
                    elements={graphElements}
                />
             </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default App;
