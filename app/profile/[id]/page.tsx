"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type Profile = {
  id: string;
  full_name: string | null;
  bio: string | null;
  avatar_url: string | null;
};

type Post = {
  id: number;
  user_id: string;
  content: string | null;
  image_url: string | null;
  created_at: string;
};

type FriendRequest = {
  id: string;
  sender_id: string;
  receiver_id: string;
  status: "pending" | "accepted" | "rejected";
  created_at: string;
  updated_at?: string;
};

type Like = {
  id: number;
  post_id: number;
  user_id: string;
};

type Comment = {
  id: number;
  post_id: number;
  user_id: string;
  comment_text: string;
  created_at: string;
};

export default function ProfilePage() {
  const params = useParams();
  const router = useRouter();

  const rawId = params.id;
  const profileId = Array.isArray(rawId) ? rawId[0] : rawId;

  const [userId, setUserId] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [friends, setFriends] = useState<Profile[]>([]);
  const [likes, setLikes] = useState<Like[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const [editMode, setEditMode] = useState(false);
  const [editName, setEditName] = useState("");
  const [editBio, setEditBio] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);

  const [messageText, setMessageText] = useState("");

  const getError = (error: unknown) =>
    error instanceof Error ? error.message : "কাজটি সম্পন্ন করা যায়নি।";

  const loadProfile = useCallback(async () => {
    if (!profileId) {
      setNotice("প্রোফাইল ID পাওয়া যায়নি।");
      setLoading(false);
      return;
    }

    setLoading(true);
    setNotice("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        router.replace("/login");
        return;
      }

      setUserId(user.id);

      const [
        profileResult,
        postsResult,
        requestsResult,
        likesResult,
        commentsResult,
      ] = await Promise.all([
        supabase
          .from("profiles")
          .select("id,full_name,bio,avatar_url")
          .eq("id", profileId)
          .maybeSingle(),

        supabase
          .from("posts")
          .select("id,user_id,content,image_url,created_at")
          .eq("user_id", profileId)
          .order("created_at", { ascending: false }),

        supabase
          .from("friend_requests")
          .select("id,sender_id,receiver_id,status,created_at,updated_at")
          .or(`and(sender_id.eq.${user.id},receiver_id.eq.${profileId}),and(sender_id.eq.${profileId},receiver_id.eq.${user.id})`)
          .order("created_at", { ascending: false }),

        supabase
          .from("likes")
          .select("id,post_id,user_id"),

        supabase
          .from("comments")
          .select("id,post_id,user_id,comment_text,created_at")
          .order("created_at", { ascending: true }),
      ]);

      if (profileResult.error) throw profileResult.error;
      if (postsResult.error) throw postsResult.error;
      if (requestsResult.error) throw requestsResult.error;
      if (likesResult.error) throw likesResult.error;
      if (commentsResult.error) throw commentsResult.error;

      const foundProfile = profileResult.data as Profile | null;

      if (!foundProfile) {
        setProfile(null);
        setNotice("এই ব্যবহারকারীর প্রোফাইল পাওয়া যায়নি।");
        return;
      }

      setProfile(foundProfile);
      setEditName(foundProfile.full_name || "");
      setEditBio(foundProfile.bio || "");
      setPosts((postsResult.data || []) as Post[]);
      setRequests((requestsResult.data || []) as FriendRequest[]);
      setLikes((likesResult.data || []) as Like[]);
      setComments((commentsResult.data || []) as Comment[]);

      const accepted = (requestsResult.data || []) as FriendRequest[];

      const friendIds = accepted
        .filter((item) => item.status === "accepted")
        .map((item) =>
          item.sender_id === user.id ? item.receiver_id : item.sender_id
        );

      if (friendIds.length > 0) {
        const { data: friendData, error: friendError } = await supabase
          .from("profiles")
          .select("id,full_name,bio,avatar_url")
          .in("id", friendIds);

        if (friendError) throw friendError;
        setFriends((friendData || []) as Profile[]);
      } else {
        setFriends([]);
      }
    } catch (error) {
      console.error("Profile loading error:", error);
      setNotice(getError(error));
    } finally {
      setLoading(false);
    }
  }, [profileId, router]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const relationship = requests.find(
    (item) =>
      item.sender_id === userId && item.receiver_id === profileId
        ? true
        : item.sender_id === profileId && item.receiver_id === userId
  );

  const isOwnProfile = userId === profileId;

  const isFriend = relationship?.status === "accepted";

  const isSentRequest =
    relationship?.status === "pending" &&
    relationship.sender_id === userId;

  const isReceivedRequest =
    relationship?.status === "pending" &&
    relationship.receiver_id === userId;

  async function sendFriendRequest() {
    if (!userId || !profileId || busy || isOwnProfile || isFriend) return;

    setBusy(true);
    setNotice("");

    try {
      if (relationship?.status === "rejected") {
        const { error: deleteError } = await supabase
          .from("friend_requests")
          .delete()
          .eq("id", relationship.id);

        if (deleteError) throw deleteError;
      }

      const { error } = await supabase.from("friend_requests").insert({
        sender_id: userId,
        receiver_id: profileId,
        status: "pending",
      });

      if (error) throw error;

      setNotice("Friend Request পাঠানো হয়েছে।");
      await loadProfile();
    } catch (error) {
      setNotice(`Friend Request পাঠানো যায়নি: ${getError(error)}`);
    } finally {
      setBusy(false);
    }
  }

  async function cancelFriendRequest() {
    if (!relationship || busy || !isSentRequest) return;

    setBusy(true);
    setNotice("");

    try {
      const { error } = await supabase
        .from("friend_requests")
        .delete()
        .eq("id", relationship.id)
        .eq("sender_id", userId)
        .eq("status", "pending");

      if (error) throw error;

      setNotice("Friend Request বাতিল করা হয়েছে।");
      await loadProfile();
    } catch (error) {
      setNotice(`Request বাতিল করা যায়নি: ${getError(error)}`);
    } finally {
      setBusy(false);
    }
  }

  async function respondToRequest(status: "accepted" | "rejected") {
    if (!relationship || busy || !isReceivedRequest) return;

    setBusy(true);
    setNotice("");

    try {
      const { error } = await supabase
        .from("friend_requests")
        .update({
          status,
          updated_at: new Date().toISOString(),
        })
        .eq("id", relationship.id)
        .eq("receiver_id", userId)
        .eq("status", "pending");

      if (error) throw error;

      setNotice(
        status === "accepted"
          ? "Friend Request গ্রহণ করা হয়েছে।"
          : "Friend Request প্রত্যাখ্যান করা হয়েছে।"
      );

      await loadProfile();
    } catch (error) {
      setNotice(`Request আপডেট করা যায়নি: ${getError(error)}`);
    } finally {
      setBusy(false);
    }
  }

  async function saveProfile() {
    if (!isOwnProfile || busy) return;

    setBusy(true);
    setNotice("");

    try {
      let avatarUrl = profile?.avatar_url || null;

      if (avatarFile) {
        const extension = avatarFile.name.split(".").pop() || "jpg";
        const path = `${userId}/${Date.now()}.${extension}`;

        const { error: uploadError } = await supabase.storage
          .from("avatars")
          .upload(path, avatarFile, { upsert: true });

        if (uploadError) throw uploadError;

        const { data } = supabase.storage
          .from("avatars")
          .getPublicUrl(path);

        avatarUrl = data.publicUrl;
      }

      const { error } = await supabase
        .from("profiles")
        .upsert(
          {
            id: userId,
            full_name: editName.trim(),
            bio: editBio.trim(),
            avatar_url: avatarUrl,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "id" }
        );

      if (error) throw error;

      setEditMode(false);
      setAvatarFile(null);
      setNotice("তোমার প্রোফাইল আপডেট হয়েছে।");

      await loadProfile();
    } catch (error) {
      setNotice(`প্রোফাইল আপডেট করা যায়নি: ${getError(error)}`);
    } finally {
      setBusy(false);
    }
  }

  async function sendMessage() {
    if (!messageText.trim() || !userId || !profileId || busy) return;

    setBusy(true);
    setNotice("");

    try {
      const { error } = await supabase.from("messages").insert({
        sender_id: userId,
        recipient_id: profileId,
        content: messageText.trim(),
      });

      if (error) throw error;

      setMessageText("");
      setNotice("মেসেজ পাঠানো হয়েছে।");
    } catch (error) {
      setNotice(`মেসেজ পাঠানো যায়নি: ${getError(error)}`);
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <main style={styles.center}>প্রোফাইল লোড হচ্ছে...</main>;
  }

  if (!profile) {
    return (
      <main style={styles.center}>
        <h2>প্রোফাইল পাওয়া যায়নি</h2>
        <p>{notice}</p>
        <Link href="/" style={styles.link}>← Home-এ ফিরে যাও</Link>
      </main>
    );
  }

  return (
    <main style={styles.page}>
      <div style={styles.container}>
        <div style={styles.topBar}>
          <Link href="/" style={styles.link}>← MySocial Home</Link>
          {isOwnProfile && (
            <button
              onClick={() => router.push("/")}
              style={styles.secondaryButton}
            >
              Home
            </button>
          )}
        </div>

        {notice && (
          <div style={styles.notice}>
            {notice}
            <button
              onClick={() => setNotice("")}
              style={styles.closeNotice}
            >
              ×
            </button>
          </div>
        )}

        <section style={styles.profileCard}>
          <div style={styles.cover} />

          <div style={styles.profileBody}>
            {profile.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={profile.full_name || "Profile"}
                style={styles.avatar}
              />
            ) : (
              <div style={styles.avatarPlaceholder}>
                {profile.full_name?.charAt(0)?.toUpperCase() || "U"}
              </div>
            )}

            <h1 style={styles.name}>
              {profile.full_name || "MySocial User"}
            </h1>

            <p style={styles.bio}>
              {profile.bio || "এখনো কোনো Bio যোগ করা হয়নি।"}
            </p>

            <p style={styles.friendCount}>
              🤝 {friends.length} Friends
            </p>

            {isOwnProfile ? (
              <button
                onClick={() => setEditMode(!editMode)}
                style={styles.primaryButton}
              >
                {editMode ? "Close Edit" : "✏️ Edit Profile"}
              </button>
            ) : (
              <div style={styles.actions}>
                {!relationship && (
                  <button
                    onClick={sendFriendRequest}
                    disabled={busy}
                    style={styles.primaryButton}
                  >
                    {busy ? "অপেক্ষা করো..." : "➕ Add Friend"}
                  </button>
                )}

                {isSentRequest && (
                  <button
                    onClick={cancelFriendRequest}
                    disabled={busy}
                    style={styles.secondaryButton}
                  >
                    Cancel Request
                  </button>
                )}

                {isReceivedRequest && (
                  <>
                    <button
                      onClick={() => respondToRequest("accepted")}
                      disabled={busy}
                      style={styles.primaryButton}
                    >
                      ✓ Accept Request
                    </button>

                    <button
                      onClick={() => respondToRequest("rejected")}
                      disabled={busy}
                      style={styles.dangerButton}
                    >
                      Reject
                    </button>
                  </>
                )}

                {isFriend && (
                  <span style={styles.friendBadge}>✓ Friends</span>
                )}

                {relationship?.status === "rejected" && (
                  <button
                    onClick={sendFriendRequest}
                    disabled={busy}
                    style={styles.primaryButton}
                  >
                    Add Friend Again
                  </button>
                )}

                <button
                  onClick={() => {
                    const box = document.getElementById("profile-message");
                    box?.scrollIntoView({ behavior: "smooth" });
                  }}
                  style={styles.secondaryButton}
                >
                  💬 Message
                </button>
              </div>
            )}
          </div>
        </section>

        {editMode && isOwnProfile && (
          <section style={styles.card}>
            <h2 style={styles.heading}>Edit Profile</h2>

            <label style={styles.label}>Profile Picture</label>
            <input
              type="file"
              accept="image/*"
              onChange={(event) =>
                setAvatarFile(event.target.files?.[0] || null)
              }
            />

            <label style={styles.label}>Full Name</label>
            <input
              value={editName}
              onChange={(event) => setEditName(event.target.value)}
              style={styles.input}
            />

            <label style={styles.label}>Bio</label>
            <textarea
              value={editBio}
              onChange={(event) => setEditBio(event.target.value)}
              style={styles.textarea}
            />

            <button
              onClick={saveProfile}
              disabled={busy}
              style={styles.primaryButton}
            >
              {busy ? "Saving..." : "Save Changes"}
            </button>
          </section>
        )}

        {!isOwnProfile && (
          <section id="profile-message" style={styles.card}>
            <h2 style={styles.heading}>Send Message</h2>
            <textarea
              value={messageText}
              onChange={(event) => setMessageText(event.target.value)}
              placeholder={`${profile.full_name || "এই ব্যবহারকারী"}-কে মেসেজ লিখো...`}
              style={styles.textarea}
            />
            <button
              onClick={sendMessage}
              disabled={busy || !messageText.trim()}
              style={styles.primaryButton}
            >
              {busy ? "Sending..." : "Send Message"}
            </button>
          </section>
        )}

        <section style={styles.card}>
          <h2 style={styles.heading}>Friends ({friends.length})</h2>

          {friends.length === 0 && (
            <p style={styles.muted}>এখনো কোনো Friend নেই।</p>
          )}

          <div style={styles.friendsGrid}>
            {friends.map((friend) => (
              <Link
                href={`/profile/${friend.id}`}
                key={friend.id}
                style={styles.friendItem}
              >
                {friend.avatar_url ? (
                  <img
                    src={friend.avatar_url}
                    alt={friend.full_name || "Friend"}
                    style={styles.friendAvatar}
                  />
                ) : (
                  <div style={styles.friendPlaceholder}>
                    {friend.full_name?.charAt(0)?.toUpperCase() || "U"}
                  </div>
                )}
                <span>{friend.full_name || "MySocial User"}</span>
              </Link>
            ))}
          </div>
        </section>

        <section style={styles.postsSection}>
          <h2 style={styles.heading}>
            {profile.full_name || "User"}-এর Posts
          </h2>

          {posts.length === 0 && (
            <div style={styles.card}>
              এই ব্যবহারকারী এখনো কোনো পোস্ট করেননি।
            </div>
          )}

          {posts.map((post) => {
            const postLikes = likes.filter(
              (like) => like.post_id === post.id
            );

            const postComments = comments.filter(
              (comment) => comment.post_id === post.id
            );

            return (
              <article key={post.id} style={styles.card}>
                <div style={styles.postHeader}>
                  <strong>{profile.full_name || "MySocial User"}</strong>
                  <small style={styles.muted}>
                    {new Date(post.created_at).toLocaleString()}
                  </small>
                </div>

                {post.content && (
                  <p style={styles.postContent}>{post.content}</p>
                )}

                {post.image_url && (
                  <img
                    src={post.image_url}
                    alt="Post"
                    style={styles.postImage}
                  />
                )}

                <div style={styles.postStats}>
                  ❤️ {postLikes.length} Likes
                  <span> · </span>
                  💬 {postComments.length} Comments
                </div>

                {postComments.map((comment) => (
                  <div key={comment.id} style={styles.comment}>
                    <strong>
                      {comment.user_id === userId
                        ? "You"
                        : "MySocial User"}
                    </strong>
                    <span>{comment.comment_text}</span>
                  </div>
                ))}
              </article>
            );
          })}
        </section>
      </div>
    </main>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    background: "#f0f2f5",
    color: "#1c1e21",
    padding: "20px 12px",
  },
  container: {
    maxWidth: 850,
    margin: "0 auto",
  },
  center: {
    minHeight: "70vh",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 15,
    padding: 20,
    textAlign: "center",
  },
  topBar: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 15,
  },
  link: {
    color: "#1877f2",
    textDecoration: "none",
    fontWeight: 700,
  },
  profileCard: {
    background: "#fff",
    borderRadius: 12,
    overflow: "hidden",
    boxShadow: "0 2px 8px #00000010",
    marginBottom: 18,
  },
  cover: {
    height: 190,
    background: "linear-gradient(120deg,#1877f2,#7546c8)",
  },
  profileBody: {
    padding: "0 20px 25px",
    textAlign: "center",
  },
  avatar: {
    width: 130,
    height: 130,
    borderRadius: "50%",
    objectFit: "cover",
    border: "5px solid white",
    marginTop: -65,
    background: "#fff",
  },
  avatarPlaceholder: {
    width: 130,
    height: 130,
    borderRadius: "50%",
    border: "5px solid white",
    margin: "-65px auto 0",
    background: "#1877f2",
    color: "#fff",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 45,
    fontWeight: 700,
  },
  name: {
    fontSize: 28,
    margin: "12px 0 5px",
  },
  bio: {
    color: "#65676b",
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
  },
  friendCount: {
    color: "#65676b",
    fontWeight: 600,
  },
  actions: {
    display: "flex",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: 10,
  },
  primaryButton: {
    background: "#1877f2",
    color: "#fff",
    border: 0,
    borderRadius: 7,
    padding: "11px 18px",
    fontWeight: 700,
    cursor: "pointer",
    marginTop: 8,
  },
  secondaryButton: {
    background: "#e4e6eb",
    color: "#1c1e21",
    border: 0,
    borderRadius: 7,
    padding: "11px 18px",
    fontWeight: 700,
    cursor: "pointer",
  },
  dangerButton: {
    background: "#dc3545",
    color: "#fff",
    border: 0,
    borderRadius: 7,
    padding: "11px 18px",
    cursor: "pointer",
  },
  friendBadge: {
    background: "#e7f3ff",
    color: "#1877f2",
    padding: "11px 18px",
    borderRadius: 7,
    fontWeight: 700,
  },
  card: {
    background: "#fff",
    padding: 20,
    borderRadius: 11,
    marginBottom: 17,
    boxShadow: "0 1px 5px #0000000b",
  },
  heading: {
    fontSize: 21,
    margin: "0 0 16px",
  },
  label: {
    display: "block",
    fontWeight: 700,
    margin: "15px 0 7px",
  },
  input: {
    display: "block",
    width: "100%",
    boxSizing: "border-box",
    border: "1px solid #ccd0d5",
    borderRadius: 7,
    padding: 11,
    font: "inherit",
    marginBottom: 10,
  },
  textarea: {
    width: "100%",
    minHeight: 90,
    boxSizing: "border-box",
    border: "1px solid #ccd0d5",
    borderRadius: 8,
    padding: 12,
    font: "inherit",
    resize: "vertical",
    marginBottom: 10,
  },
  notice: {
    background: "#fff7d6",
    color: "#654d00",
    padding: 12,
    borderRadius: 8,
    marginBottom: 15,
    overflowWrap: "anywhere",
  },
  closeNotice: {
    float: "right",
    border: 0,
    background: "transparent",
    cursor: "pointer",
    fontSize: 18,
  },
  friendsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill,minmax(125px,1fr))",
    gap: 12,
  },
  friendItem: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 7,
    padding: 10,
    background: "#f7f8fa",
    borderRadius: 9,
    textDecoration: "none",
    color: "#1877f2",
    fontWeight: 600,
    textAlign: "center",
    overflowWrap: "anywhere",
  },
  friendAvatar: {
    width: 65,
    height: 65,
    borderRadius: "50%",
    objectFit: "cover",
  },
  friendPlaceholder: {
    width: 65,
    height: 65,
    borderRadius: "50%",
    background: "#dbeafe",
    color: "#1877f2",
    display: "grid",
    placeItems: "center",
    fontSize: 25,
    fontWeight: 700,
  },
  postsSection: {
    marginTop: 22,
  },
  muted: {
    color: "#65676b",
  },
  postHeader: {
    display: "flex",
    flexDirection: "column",
    gap: 5,
  },
  postContent: {
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
    lineHeight: 1.5,
  },
  postImage: {
    width: "100%",
    maxHeight: 550,
    objectFit: "contain",
    borderRadius: 9,
    background: "#f3f4f6",
  },
  postStats: {
    borderTop: "1px solid #eee",
    borderBottom: "1px solid #eee",
    padding: "12px 0",
    marginTop: 12,
    color: "#65676b",
    fontSize: 14,
  },
  comment: {
    display: "flex",
    flexWrap: "wrap",
    gap: 8,
    background: "#f0f2f5",
    padding: 10,
    borderRadius: 8,
    marginTop: 8,
    fontSize: 14,
  },
};