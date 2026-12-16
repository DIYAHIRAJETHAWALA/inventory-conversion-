import React, { createContext, useContext, useState } from 'react';

export type UserRole = 'Admin' | 'Factory Staff' | 'Franchise';

interface RoleContextValue {
  role: UserRole;
  setRole: (role: UserRole) => void;
}

const RoleContext = createContext<RoleContextValue>({
  role: 'Admin',
  setRole: () => {},
});

export const RoleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [role, setRoleState] = useState<UserRole>(() => {
    const saved = localStorage.getItem('restostock_role');
    if (saved === 'Admin' || saved === 'Factory Staff' || saved === 'Franchise') return saved;
    return 'Admin';
  });

  const setRole = (r: UserRole) => {
    setRoleState(r);
    localStorage.setItem('restostock_role', r);
  };

  return <RoleContext.Provider value={{ role, setRole }}>{children}</RoleContext.Provider>;
};

export const useRole = () => useContext(RoleContext);
