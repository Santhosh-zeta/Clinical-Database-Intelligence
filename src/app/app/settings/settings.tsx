'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Building2, Database, HeartPulse, Receipt, UserRound } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader } from '@/components/app/page-header';
import { OrganizationTab } from './_components/organization-tab';
import { ClinicalTab } from './_components/clinical-tab';
import { BillingTab } from './_components/billing-tab';
import { ProfileTab } from './_components/profile-tab';
import { DataTab } from './_components/data-tab';

const TABS = [
  { value: 'organization', label: 'Organization', icon: Building2 },
  { value: 'clinical', label: 'Clinical', icon: HeartPulse },
  { value: 'billing', label: 'Billing', icon: Receipt },
  { value: 'profile', label: 'Profile', icon: UserRound },
  { value: 'data', label: 'Data', icon: Database },
] as const;
type TabValue = (typeof TABS)[number]['value'];

function isTab(value: string | null): value is TabValue {
  return TABS.some((t) => t.value === value);
}

export function Settings() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const requested = params.get('tab');
  const tab: TabValue = isTab(requested) ? requested : 'organization';

  const onChange = (value: string) => {
    const next = new URLSearchParams(params.toString());
    next.set('tab', value);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };

  return (
    <div className="animate-fade-in">
      <PageHeader title="Settings" description="Workspace configuration, clinical escalation rules and your own account." />
      <Tabs value={tab} onValueChange={onChange}>
        <TabsList>
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              <t.icon /> {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="organization">
          <OrganizationTab />
        </TabsContent>
        <TabsContent value="clinical">
          <ClinicalTab />
        </TabsContent>
        <TabsContent value="billing">
          <BillingTab />
        </TabsContent>
        <TabsContent value="profile">
          <ProfileTab />
        </TabsContent>
        <TabsContent value="data">
          <DataTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
