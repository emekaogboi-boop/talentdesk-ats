import { Suspense } from "react";
import { JobDetail } from "@/components/job-detail";
import { SiteHeader } from "@/components/site-header";
import { Spinner } from "@/components/ui";

type JobPageProps = { params: Promise<{ id: string }> };

async function JobContent({ params }: JobPageProps) {
  const { id } = await params;
  return <JobDetail id={id} />;
}

export default function JobPage({ params }: JobPageProps) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <SiteHeader />
      <main className="flex-1">
        <Suspense fallback={<Spinner label="Loading role" />}>
          <JobContent params={params} />
        </Suspense>
      </main>
    </div>
  );
}
