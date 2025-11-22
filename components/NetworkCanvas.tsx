import React, { useEffect, useRef } from 'react';
import cytoscape from 'cytoscape';
import { X, Share2, Download, ZoomIn, ZoomOut } from 'lucide-react';
import { CytoscapeElement } from '../types';

interface NetworkCanvasProps {
  onClose: () => void;
  elements: CytoscapeElement[];
}

const NetworkCanvas: React.FC<NetworkCanvasProps> = ({ onClose, elements }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<cytoscape.Core | null>(null);

  // Initialize Cytoscape (Empty)
  useEffect(() => {
    if (containerRef.current && !cyRef.current) {
      cyRef.current = cytoscape({
        container: containerRef.current,
        style: [
          {
            selector: 'node',
            style: {
              'background-color': '#F4977A',
              'label': 'data(label)',
              'color': '#666',
              'font-size': '12px',
              'text-valign': 'center',
              'text-halign': 'center',
              'width': '40px',
              'height': '40px',
              'border-width': 2,
              'border-color': '#fff',
              'text-wrap': 'wrap',
              'text-max-width': '80px'
            }
          },
          {
            selector: 'node[query]',
            style: {
              'background-color': '#F97316',
              'border-color': '#111827',
              'border-width': 3,
              'width': '48px',
              'height': '48px',
              'font-size': '13px',
              'color': '#111827'
            }
          },
          {
            selector: 'node[type="transcription_factor"]',
            style: {
              'background-color': '#F4977A', // Orange for TFs
              'shape': 'diamond',
              'width': '50px',
              'height': '50px'
            }
          },
          {
            selector: 'node[type="protein"]',
            style: {
              'background-color': '#8BBFF9', // Blue for proteins
              'shape': 'ellipse'
            }
          },
          {
            selector: 'edge',
            style: {
              'width': 2,
              'line-color': '#ccc',
              'target-arrow-color': '#ccc',
              'target-arrow-shape': 'triangle',
              'curve-style': 'bezier',
              'opacity': 0.8
            }
          },
          {
            selector: ':selected',
            style: {
              'background-color': '#555',
              'line-color': '#555',
              'target-arrow-color': '#555',
              'source-arrow-color': '#555'
            }
          }
        ],
        layout: { name: 'grid' } // Initial dummy layout
      });
    }

    return () => {
        // Cleanup handled by parent unmounting usually, but good practice
    };
  }, []);

  // Update Graph when elements prop changes
  useEffect(() => {
    if (cyRef.current && elements.length > 0) {
        const cy = cyRef.current;
        
        // Remove existing
        cy.elements().remove();
        
        // Add new
        cy.add(elements);
        
        // If no query flag provided, infer query nodes by highest degree to ensure they stand out
        const providedQuery = cy.nodes('[query]').length > 0;
        if (!providedQuery) {
            const nodes = cy.nodes();
            let maxDegree = -1;
            let hubs = cy.collection();
            nodes.forEach((n) => {
                const deg = n.degree();
                if (deg > maxDegree) {
                    maxDegree = deg;
                    hubs = cy.collection(n);
                } else if (deg === maxDegree) {
                    hubs = hubs.add(n);
                }
            });
            if (maxDegree >= 0 && hubs.length > 0) {
                hubs.forEach(n => n.data('query', true));
            }
        }
        
        // Run Layout
        cy.layout({ 
            name: 'cose', 
            animate: true, 
            animationDuration: 800,
            padding: 50,
            nodeOverlap: 20,
            componentSpacing: 100,
        }).run();
    }
  }, [elements]);

  const handleZoomIn = () => {
      cyRef.current?.zoom(cyRef.current.zoom() * 1.2);
  };

  const handleZoomOut = () => {
      cyRef.current?.zoom(cyRef.current.zoom() * 0.8);
  };

  const handleFit = () => {
      cyRef.current?.fit(undefined, 50);
  };

  return (
    <div className="h-full flex flex-col bg-white overflow-hidden">
      {/* Canvas Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-gray-50/50">
        <div className="flex items-center gap-2">
            <div className="p-1.5 bg-orange-100 rounded-md text-orange-600">
                <Share2 size={16} />
            </div>
            <div>
                <h3 className="font-semibold text-gray-800 text-sm leading-tight">Network Visualization</h3>
                <p className="text-[10px] text-gray-500">Interactive Canvas</p>
            </div>
        </div>
        <div className="flex items-center gap-1">
            <button onClick={handleFit} className="p-1.5 hover:bg-gray-200 rounded text-gray-600" title="Fit to Screen">
                <Download size={16} />
            </button>
             <button onClick={handleZoomOut} className="p-1.5 hover:bg-gray-200 rounded text-gray-600">
                <ZoomOut size={16} />
            </button>
             <button onClick={handleZoomIn} className="p-1.5 hover:bg-gray-200 rounded text-gray-600">
                <ZoomIn size={16} />
            </button>
            <div className="w-px h-4 bg-gray-300 mx-1"></div>
            <button onClick={onClose} className="p-1.5 hover:bg-red-50 hover:text-red-500 rounded transition-colors text-gray-500">
                <X size={18} />
            </button>
        </div>
      </div>

      {/* Cytoscape Container */}
      <div className="flex-1 relative bg-white" ref={containerRef}>
          {/* Optional Overlay hint */}
          <div className="absolute bottom-4 left-4 z-10 bg-white/80 backdrop-blur px-2 py-1 rounded text-[10px] text-gray-400 pointer-events-none border border-gray-100">
              Powered by Cytoscape.js
          </div>
      </div>
    </div>
  );
};

export default NetworkCanvas;
