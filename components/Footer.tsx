import React from 'react';

const Footer: React.FC = () => {
  return (
    <footer className="shrink-0 mt-auto px-6 py-4 border-t border-gray-300 bg-na-bg text-xs text-gray-700">
      <div className="max-w-6xl mx-auto flex justify-center">
        <div className="text-center text-gray-500 text-[10px]">
            Please review AI-generated answers carefully; mistakes can occur.
        </div>
      </div>
    </footer>
  );
};

export default Footer;