import React from 'react';
import { Image, List, HelpCircle } from 'lucide-react';

interface HeaderProps {
    isCanvasOpen?: boolean;
    onToggleCanvas?: () => void;
}

const Header: React.FC<HeaderProps> = ({ isCanvasOpen, onToggleCanvas }) => {
  return (
    <header className="bg-white/80 backdrop-blur-sm border-b border-gray-300 px-6 py-3 shadow-sm flex flex-col md:flex-row items-center justify-between shrink-0 z-20 relative">
      <div className="flex items-center gap-4 mb-2 md:mb-0">
        {/* Logo Placeholder */}
        <div className="relative w-16 h-16 rounded-full overflow-hidden border-2 border-orange-200 shrink-0">
          <img 
            src="https://picsum.photos/100/100" 
            alt="NetworkAnalyst Logo" 
            className="object-cover w-full h-full opacity-80"
          />
          <div className="absolute inset-0 flex items-center justify-center bg-white/30 font-bold text-orange-600 text-lg shadow-inner">
            4.0
          </div>
        </div>
        
        <div className="flex flex-col md:flex-row md:items-center gap-2">
          <h1 className="text-2xl font-serif font-bold text-gray-700 tracking-tight">
            NetworkAnalyst
          </h1>
          <div className="hidden md:block w-px h-6 bg-orange-400 mx-2"></div>
          <span className="text-sm md:text-lg font-serif text-gray-600 italic">
            Navigating Molecular, Cellular, and Phenotypic Networks for Systems Insights
          </span>
        </div>
      </div>

      <nav className="flex items-center gap-6 text-sm font-medium text-gray-700">
        
        <a href="#" className="flex items-center gap-1.5 hover:text-orange-600 transition-colors">
          <Image size={16} />
          <span className="hidden lg:inline">Gallery</span>
        </a>
        <a href="#" className="flex items-center gap-1.5 hover:text-orange-600 transition-colors">
          <List size={16} />
          <span className="hidden lg:inline">Updates</span>
        </a>
        <a href="#" className="flex items-center gap-1.5 hover:text-orange-600 transition-colors">
          <HelpCircle size={16} />
          <span className="hidden lg:inline">Forum</span>
        </a>
      </nav>
    </header>
  );
};

export default Header;