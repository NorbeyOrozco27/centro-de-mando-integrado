import React from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '../lib/utils';

interface FilterInputProps {
  placeholder: string;
  value: string;
  onChange: (val: string) => void;
  icon?: any;
  className?: string;
}

export const FilterInput = ({ 
  placeholder, 
  value, 
  onChange, 
  icon: Icon,
  className
}: FilterInputProps) => (
  <div className={cn("relative flex items-center group", className)}>
    {Icon && <Icon className="absolute left-1.5 w-2.5 h-2.5 text-slate-600 group-hover:text-blue-400 transition-colors" />}
    <input 
      className={cn(
        "w-full bg-[#1a202c] border-none text-[10px] py-1 outline-none text-white hover:bg-slate-800 focus:bg-slate-800 transition-all rounded",
        Icon ? "pl-5" : "pl-1.5",
        value ? "pr-6" : "pr-1.5"
      )} 
      placeholder={placeholder}
      value={value}
      onChange={e => onChange(e.target.value)}
    />
    {value && (
      <button 
        onClick={() => onChange('')}
        className="absolute right-1 p-0.5 text-slate-600 hover:text-white hover:bg-slate-700 rounded transition-all"
      >
        <X className="w-2.5 h-2.5" />
      </button>
    )}
  </div>
);
