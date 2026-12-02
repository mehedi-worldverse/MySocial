import { Suspense } from "react";
import ProfileClient from "./ProfileClient";

type PageProps = {
  params: Promise<{
    id: string;
  }>;
};

async function ProfileContent({ params }: PageProps) {
  const { id } = await params;

  return <ProfileClient profileId={id} />;
}

export default function ProfilePage({ params }: PageProps) {
  return (
    <Suspense
      fallback={
        <main
          style={{
            minHeight: "70vh",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            fontSize: 18,
          }}
        >
          প্রোফাইল লোড হচ্ছে...
        </main>
      }
    >
      <ProfileContent params={params} />
    </Suspense>
  );
}