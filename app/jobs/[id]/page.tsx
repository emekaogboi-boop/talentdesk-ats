import { Suspense } from "react";
import { JobDetail } from "@/components/job-detail";
import { SiteHeader } from "@/components/site-header";
import { Spinner } from "@/components/ui";

async function JobContent({ params }: { params: PageProps<"/jobs/[id]">["params"] }) {
  const { id } = await params;
  return <JobDetail id={id} />;
}

export default function JobPage({ params }: PageProps<"/jobs/[id]">) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <SiteHeader />
      <main className="flex-1">
        <Suspense fallback={<Spinner label="Loading role" />}>
          <JobContent params={params} />
        </Suspense>
      </main>
    </div>
  );
}
