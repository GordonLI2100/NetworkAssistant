import React, { useState } from 'react';
import Header from './components/Header';
import Footer from './components/Footer';
import ChatInterface from './components/ChatInterface';
import NetworkCanvas from './components/NetworkCanvas';
import { CytoscapeElement } from './types';

const App: React.FC = () => {
  const [isCanvasOpen, setIsCanvasOpen] = useState(false);
  const [graphElements, setGraphElements] = useState<CytoscapeElement[]>([]);
  const [canvasWidth, setCanvasWidth] = useState(0.45); // fraction of viewport width in use by canvas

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
        <div
          className="flex flex-col min-w-0 transition-all duration-300 ease-in-out relative z-0"
          style={{
            flexBasis: isCanvasOpen ? `${Math.max(0.25, 1 - canvasWidth) * 100}%` : '100%',
            maxWidth: isCanvasOpen ? `${Math.max(0.25, 1 - canvasWidth) * 100}%` : '100%'
          }}
        >
           <ChatInterface 
                onOpenCanvas={() => setIsCanvasOpen(true)} 
                onUpdateGraph={setGraphElements}
                onCloseCanvas={() => setIsCanvasOpen(false)}
           />
        </div>

        {/* Drag Handle (visible when canvas open) */}
        {isCanvasOpen && (
          <div
            className="relative z-20"
            style={{ width: '10px', cursor: 'col-resize' }}
            onMouseDown={(e) => {
              e.preventDefault();
              const handleMouseMove = (moveEvent: MouseEvent) => {
                const ratio = moveEvent.clientX / window.innerWidth;
                const chatWidth = Math.max(0.25, Math.min(0.75, ratio)); // chat keeps at least 25%, at most 75%
                setCanvasWidth(1 - chatWidth);
              };
              const handleMouseUp = () => {
                window.removeEventListener('mousemove', handleMouseMove);
                window.removeEventListener('mouseup', handleMouseUp);
              };
              window.addEventListener('mousemove', handleMouseMove);
              window.addEventListener('mouseup', handleMouseUp);
            }}
          >
            <div className="w-[2px] h-full bg-gray-200 mx-auto" />
          </div>
        )}

        {/* Canvas Area - Slides in */}
        <div
          className="transition-all duration-300 ease-in-out overflow-hidden relative z-10 flex flex-col"
          style={{
            flexBasis: isCanvasOpen ? `${canvasWidth * 100}%` : '0%',
            maxWidth: isCanvasOpen ? `${canvasWidth * 100}%` : '0%',
            opacity: isCanvasOpen ? 1 : 0,
            pointerEvents: isCanvasOpen ? 'auto' : 'none',
            transform: isCanvasOpen ? 'translateX(0)' : 'translateX(100%)'
          }}
        >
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
