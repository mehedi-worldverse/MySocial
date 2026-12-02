"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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

type FriendRequest = {
  id: string;
  sender_id: string;
  receiver_id: string;
  status: "pending" | "accepted" | "rejected";
  created_at: string;
  updated_at?: string;
};

type Message = {
  id: number;
  sender_id: string;
  recipient_id: string;
  content: string;
  created_at: string;
  read_at: string | null;
};

type Tab = "feed" | "requests" | "friends" | "inbox" | "profile";

export default function HomePage() {
  const [userId, setUserId] = useState("");
  const [myProfile, setMyProfile] = useState<Profile | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [likes, setLikes] = useState<Like[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);

  const [tab, setTab] = useState<Tab>("feed");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const [postText, setPostText] = useState("");
  const [postFile, setPostFile] = useState<File | null>(null);
  const [commentText, setCommentText] = useState<Record<number, string>>({});

  const [editName, setEditName] = useState("");
  const [editBio, setEditBio] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);

  const [activeChatId, setActiveChatId] = useState("");
  const [messageText, setMessageText] = useState("");

  const getError = (error: unknown) =>
    error instanceof Error ? error.message : "কাজটি সম্পন্ন করা যায়নি।";

  const loadData = useCallback(async () => {
    setLoading(true);
    setNotice("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        window.location.href = "/login";
        return;
      }

      setUserId(user.id);

      const [
        profileResult,
        profilesResult,
        postsResult,
        likesResult,
        commentsResult,
        requestsResult,
        messagesResult,
      ] = await Promise.all([
        supabase
          .from("profiles")
          .select("id,full_name,bio,avatar_url")
          .eq("id", user.id)
          .maybeSingle(),

        supabase
          .from("profiles")
          .select("id,full_name,bio,avatar_url"),

        supabase
          .from("posts")
          .select("id,user_id,content,image_url,created_at")
          .order("created_at", { ascending: false }),

        supabase
          .from("likes")
          .select("id,post_id,user_id"),

        supabase
          .from("comments")
          .select("id,post_id,user_id,comment_text,created_at")
          .order("created_at", { ascending: true }),

        supabase
          .from("friend_requests")
          .select("id,sender_id,receiver_id,status,created_at,updated_at")
          .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
          .order("created_at", { ascending: false }),

        supabase
          .from("messages")
          .select("id,sender_id,recipient_id,content,created_at,read_at")
          .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`)
          .order("created_at", { ascending: true }),
      ]);

      if (profileResult.error) throw profileResult.error;
      if (profilesResult.error) throw profilesResult.error;
      if (postsResult.error) throw postsResult.error;
      if (likesResult.error) throw likesResult.error;
      if (commentsResult.error) throw commentsResult.error;
      if (requestsResult.error) throw requestsResult.error;
      if (messagesResult.error) throw messagesResult.error;

      const ownProfile = (profileResult.data || null) as Profile | null;

      setMyProfile(ownProfile);
      setProfiles((profilesResult.data || []) as Profile[]);
      setPosts((postsResult.data || []) as Post[]);
      setLikes((likesResult.data || []) as Like[]);
      setComments((commentsResult.data || []) as Comment[]);
      setRequests((requestsResult.data || []) as FriendRequest[]);
      setMessages((messagesResult.data || []) as Message[]);

      setEditName(ownProfile?.full_name || "");
      setEditBio(ownProfile?.bio || "");
    } catch (error) {
      console.error("MySocial loading error:", error);
      setNotice(getError(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const profileMap = useMemo(
    () => new Map(profiles.map((profile) => [profile.id, profile])),
    [profiles]
  );

  const incomingRequests = requests.filter(
    (request) =>
      request.receiver_id === userId && request.status === "pending"
  );

  const outgoingRequests = requests.filter(
    (request) =>
      request.sender_id === userId && request.status === "pending"
  );

  const acceptedRequests = requests.filter(
    (request) => request.status === "accepted"
  );

  const friendIds = acceptedRequests.map((request) =>
    request.sender_id === userId ? request.receiver_id : request.sender_id
  );

  const friends = profiles.filter((profile) => friendIds.includes(profile.id));

  const chatUsers = useMemo(() => {
    const ids = new Set<string>();

    messages.forEach((message) => {
      ids.add(
        message.sender_id === userId
          ? message.recipient_id
          : message.sender_id
      );
    });

    return profiles.filter((profile) => ids.has(profile.id));
  }, [messages, profiles, userId]);

  const activeChat = profiles.find(
    (profile) => profile.id === activeChatId
  );

  const activeMessages = messages.filter(
    (message) =>
      (message.sender_id === userId &&
        message.recipient_id === activeChatId) ||
      (message.sender_id === activeChatId &&
        message.recipient_id === userId)
  );

  const unreadCount = messages.filter(
    (message) => message.recipient_id === userId && !message.read_at
  ).length;

  async function createPost() {
    if ((!postText.trim() && !postFile) || busy) return;

    setBusy(true);
    setNotice("");

    try {
      let imageUrl: string | null = null;

      if (postFile) {
        const extension = postFile.name.split(".").pop() || "jpg";
        const path = `${userId}/${Date.now()}.${extension}`;

        const { error: uploadError } = await supabase.storage
          .from("post-images")
          .upload(path, postFile, { upsert: false });

        if (uploadError) throw uploadError;

        const { data } = supabase.storage
          .from("post-images")
          .getPublicUrl(path);

        imageUrl = data.publicUrl;
      }

      const { error } = await supabase.from("posts").insert({
        user_id: userId,
        content: postText.trim(),
        image_url: imageUrl,
      });

      if (error) throw error;

      setPostText("");
      setPostFile(null);
      setNotice("তোমার পোস্ট প্রকাশিত হয়েছে।");
      await loadData();
    } catch (error) {
      setNotice(`পোস্ট করা যায়নি: ${getError(error)}`);
    } finally {
      setBusy(false);
    }
  }

  async function toggleLike(postId: number) {
    const existing = likes.find(
      (like) => like.post_id === postId && like.user_id === userId
    );

    try {
      if (existing) {
        const { error } = await supabase
          .from("likes")
          .delete()
          .eq("post_id", postId)
          .eq("user_id", userId);

        if (error) throw error;
      } else {
        const { error } = await supabase.from("likes").insert({
          post_id: postId,
          user_id: userId,
        });

        if (error) throw error;
      }

      const { data, error } = await supabase
        .from("likes")
        .select("id,post_id,user_id");

      if (error) throw error;
      setLikes((data || []) as Like[]);
    } catch (error) {
      setNotice(`Like করা যায়নি: ${getError(error)}`);
    }
  }

  async function addComment(postId: number) {
    const text = commentText[postId]?.trim();
    if (!text) return;

    try {
      const { error } = await supabase.from("comments").insert({
        post_id: postId,
        user_id: userId,
        comment_text: text,
      });

      if (error) throw error;

      setCommentText((old) => ({ ...old, [postId]: "" }));

      const { data, error: readError } = await supabase
        .from("comments")
        .select("id,post_id,user_id,comment_text,created_at")
        .order("created_at", { ascending: true });

      if (readError) throw readError;
      setComments((data || []) as Comment[]);
    } catch (error) {
      setNotice(`কমেন্ট করা যায়নি: ${getError(error)}`);
    }
  }

  async function respondToFriendRequest(
    requestId: string,
    status: "accepted" | "rejected"
  ) {
    setBusy(true);
    setNotice("");

    try {
      const { error } = await supabase
        .from("friend_requests")
        .update({
          status,
          updated_at: new Date().toISOString(),
        })
        .eq("id", requestId)
        .eq("receiver_id", userId)
        .eq("status", "pending");

      if (error) throw error;

      setNotice(
        status === "accepted"
          ? "Friend Request গ্রহণ করা হয়েছে।"
          : "Friend Request প্রত্যাখ্যান করা হয়েছে।"
      );

      await loadData();
    } catch (error) {
      setNotice(`অনুরোধের উত্তর দেওয়া যায়নি: ${getError(error)}`);
    } finally {
      setBusy(false);
    }
  }

  async function cancelFriendRequest(requestId: string) {
    setBusy(true);
    setNotice("");

    try {
      const { error } = await supabase
        .from("friend_requests")
        .delete()
        .eq("id", requestId)
        .eq("sender_id", userId)
        .eq("status", "pending");

      if (error) throw error;

      setNotice("Friend Request বাতিল করা হয়েছে।");
      await loadData();
    } catch (error) {
      setNotice(`অনুরোধ বাতিল করা যায়নি: ${getError(error)}`);
    } finally {
      setBusy(false);
    }
  }

  async function saveProfile() {
    if (busy) return;

    setBusy(true);
    setNotice("");

    try {
      let avatarUrl = myProfile?.avatar_url || null;

      if (avatarFile) {
        const extension = avatarFile.name.split(".").pop() || "jpg";
        const path = `${userId}/${Date.now()}.${extension}`;

        const { error: uploadError } = await supabase.storage
          .from("avatars")
          .upload(path, avatarFile, { upsert: true });

        if (uploadError) throw uploadError;

        const { data } = supabase.storage.from("avatars").getPublicUrl(path);
        avatarUrl = data.publicUrl;
      }

      const { error } = await supabase.from("profiles").upsert(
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

      setAvatarFile(null);
      setNotice("প্রোফাইল আপডেট হয়েছে।");
      await loadData();
    } catch (error) {
      setNotice(`প্রোফাইল আপডেট করা যায়নি: ${getError(error)}`);
    } finally {
      setBusy(false);
    }
  }

  async function openChat(profileId: string) {
    setActiveChatId(profileId);
    setTab("inbox");

    const { error } = await supabase
      .from("messages")
      .update({ read_at: new Date().toISOString() })
      .eq("sender_id", profileId)
      .eq("recipient_id", userId)
      .is("read_at", null);

    if (!error) {
      await loadData();
    }
  }

  async function sendMessage() {
    const content = messageText.trim();
    if (!content || !activeChatId || busy) return;

    setBusy(true);
    setNotice("");

    try {
      const { error } = await supabase.from("messages").insert({
        sender_id: userId,
        recipient_id: activeChatId,
        content,
      });

      if (error) throw error;

      setMessageText("");
      await loadData();
    } catch (error) {
      setNotice(`মেসেজ পাঠানো যায়নি: ${getError(error)}`);
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      setNotice(error.message);
      return;
    }

    window.location.href = "/login";
  }

  if (loading) {
    return <main style={styles.center}>MySocial লোড হচ্ছে...</main>;
  }

  return (
    <main style={styles.page}>
      <header style={styles.header}>
        <Link href="/" style={styles.logo}>MySocial</Link>
        <div style={styles.headerRight}>
          {myProfile && (
            <Link href={`/profile/${userId}`} style={styles.headerProfile}>
              {myProfile.full_name || "My Profile"}
            </Link>
          )}
          <button onClick={signOut} style={styles.logout}>Logout</button>
        </div>
      </header>

      <div style={styles.layout}>
        <aside style={styles.sidebar}>
          <button onClick={() => setTab("feed")} style={tabStyle(tab === "feed")}>🏠 Home Feed</button>
          <button onClick={() => setTab("requests")} style={tabStyle(tab === "requests")}>👥 Friend Requests ({incomingRequests.length})</button>
          <button onClick={() => setTab("friends")} style={tabStyle(tab === "friends")}>🤝 Friends ({friends.length})</button>
          <button onClick={() => setTab("inbox")} style={tabStyle(tab === "inbox")}>💬 Inbox ({unreadCount})</button>
          <button onClick={() => setTab("profile")} style={tabStyle(tab === "profile")}>⚙️ Edit Profile</button>
        </aside>

        <section style={styles.main}>
          {notice && (
            <div style={styles.notice}>
              {notice}
              <button onClick={() => setNotice("")} style={styles.closeNotice}>×</button>
            </div>
          )}

          {tab === "feed" && (
            <>
              <div style={styles.card}>
                <h2 style={styles.sectionTitle}>Create a Post</h2>
                <textarea
                  value={postText}
                  onChange={(event) => setPostText(event.target.value)}
                  placeholder="তোমার মনের কথা লিখো..."
                  style={styles.textarea}
                />
                <div style={styles.row}>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(event) => setPostFile(event.target.files?.[0] || null)}
                  />
                  <button onClick={createPost} disabled={busy} style={styles.primary}>
                    {busy ? "অপেক্ষা করো..." : "Post"}
                  </button>
                </div>
                {postFile && <small>{postFile.name}</small>}
              </div>

              {posts.map((post) => {
                const author = profileMap.get(post.user_id);
                const postLikes = likes.filter((like) => like.post_id === post.id);
                const postComments = comments.filter((comment) => comment.post_id === post.id);
                const liked = postLikes.some((like) => like.user_id === userId);

                return (
                  <article key={post.id} style={styles.card}>
                    <div style={styles.postAuthor}>
                      <Avatar profile={author} />
                      <div>
                        <Link href={`/profile/${post.user_id}`} style={styles.nameLink}>
                          {author?.full_name || "MySocial User"}
                        </Link>
                        <div style={styles.muted}>{new Date(post.created_at).toLocaleString()}</div>
                      </div>
                    </div>

                    {post.content && <p style={styles.postContent}>{post.content}</p>}

                    {post.image_url && (
                      <img src={post.image_url} alt="Post" style={styles.postImage} />
                    )}

                    <div style={styles.postActions}>
                      <button onClick={() => toggleLike(post.id)} style={styles.actionButton}>
                        {liked ? "❤️ Liked" : "♡ Like"} ({postLikes.length})
                      </button>
                      <span style={styles.muted}>💬 {postComments.length} Comments</span>
                    </div>

                    <div style={styles.commentList}>
                      {postComments.map((comment) => {
                        const commenter = profileMap.get(comment.user_id);
                        return (
                          <div key={comment.id} style={styles.comment}>
                            <Link href={`/profile/${comment.user_id}`} style={styles.nameLink}>
                              {commenter?.full_name || "User"}
                            </Link>
                            <span>{comment.comment_text}</span>
                          </div>
                        );
                      })}
                    </div>

                    <div style={styles.row}>
                      <input
                        value={commentText[post.id] || ""}
                        onChange={(event) =>
                          setCommentText((old) => ({ ...old, [post.id]: event.target.value }))
                        }
                        placeholder="একটি কমেন্ট লিখো..."
                        style={styles.input}
                      />
                      <button onClick={() => addComment(post.id)} style={styles.smallPrimary}>Comment</button>
                    </div>
                  </article>
                );
              })}

              {posts.length === 0 && <div style={styles.card}>এখনো কোনো পোস্ট নেই। প্রথম পোস্টটি তুমি করো!</div>}
            </>
          )}

          {tab === "requests" && (
            <div style={styles.card}>
              <h2 style={styles.sectionTitle}>Friend Requests</h2>
              <h3 style={styles.subTitle}>Received Requests</h3>
              {incomingRequests.length === 0 && <p style={styles.muted}>কোনো নতুন অনুরোধ নেই।</p>}
              {incomingRequests.map((request) => {
                const sender = profileMap.get(request.sender_id);
                return (
                  <div key={request.id} style={styles.personRow}>
                    <Avatar profile={sender} />
                    <Link href={`/profile/${request.sender_id}`} style={styles.nameLink}>
                      {sender?.full_name || "MySocial User"}
                    </Link>
                    <button disabled={busy} onClick={() => respondToFriendRequest(request.id, "accepted")} style={styles.smallPrimary}>Accept</button>
                    <button disabled={busy} onClick={() => respondToFriendRequest(request.id, "rejected")} style={styles.smallDanger}>Reject</button>
                  </div>
                );
              })}

              <h3 style={styles.subTitle}>Sent Requests</h3>
              {outgoingRequests.length === 0 && <p style={styles.muted}>তুমি কাউকে অনুরোধ পাঠাওনি।</p>}
              {outgoingRequests.map((request) => {
                const receiver = profileMap.get(request.receiver_id);
                return (
                  <div key={request.id} style={styles.personRow}>
                    <Avatar profile={receiver} />
                    <Link href={`/profile/${request.receiver_id}`} style={styles.nameLink}>
                      {receiver?.full_name || "MySocial User"}
                    </Link>
                    <button disabled={busy} onClick={() => cancelFriendRequest(request.id)} style={styles.secondary}>Cancel</button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === "friends" && (
            <div style={styles.card}>
              <h2 style={styles.sectionTitle}>My Friends ({friends.length})</h2>
              {friends.length === 0 && <p style={styles.muted}>এখনো তোমার কোনো Friend নেই।</p>}
              {friends.map((friend) => (
                <div key={friend.id} style={styles.personRow}>
                  <Avatar profile={friend} />
                  <Link href={`/profile/${friend.id}`} style={styles.nameLink}>
                    {friend.full_name || "MySocial User"}
                  </Link>
                  <button onClick={() => openChat(friend.id)} style={styles.smallPrimary}>Message</button>
                </div>
              ))}
            </div>
          )}

          {tab === "inbox" && (
            <div style={styles.card}>
              <h2 style={styles.sectionTitle}>Inbox</h2>
              <div style={styles.inboxLayout}>
                <div style={styles.chatList}>
                  {chatUsers.map((person) => {
                    const last = messages
                      .filter((message) =>
                        (message.sender_id === userId && message.recipient_id === person.id) ||
                        (message.sender_id === person.id && message.recipient_id === userId)
                      )
                      .at(-1);

                    return (
                      <button
                        key={person.id}
                        onClick={() => openChat(person.id)}
                        style={activeChatId === person.id ? styles.chatSelected : styles.chatItem}
                      >
                        <Avatar profile={person} />
                        <span>{person.full_name || "MySocial User"}</span>
                        {last && <small>{last.content.slice(0, 24)}</small>}
                      </button>
                    );
                  })}
                  {chatUsers.length === 0 && <p style={styles.muted}>এখনো কোনো মেসেজ নেই। প্রোফাইল থেকে কাউকে Message পাঠাও।</p>}
                </div>

                <div style={styles.chatWindow}>
                  {activeChat ? (
                    <>
                      <div style={styles.chatTop}>
                        <Avatar profile={activeChat} />
                        <Link href={`/profile/${activeChat.id}`} style={styles.nameLink}>
                          {activeChat.full_name || "MySocial User"}
                        </Link>
                      </div>
                      <div style={styles.messageList}>
                        {activeMessages.map((message) => (
                          <div
                            key={message.id}
                            style={message.sender_id === userId ? styles.myMessage : styles.theirMessage}
                          >
                            <div>{message.content}</div>
                            <small>{new Date(message.created_at).toLocaleString()}</small>
                          </div>
                        ))}
                      </div>
                      <div style={styles.row}>
                        <input
                          value={messageText}
                          onChange={(event) => setMessageText(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") void sendMessage();
                          }}
                          placeholder="মেসেজ লিখো..."
                          style={styles.input}
                        />
                        <button disabled={busy} onClick={sendMessage} style={styles.smallPrimary}>Send</button>
                      </div>
                    </>
                  ) : (
                    <div style={styles.emptyChat}>একটি conversation নির্বাচন করো।</div>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === "profile" && (
            <div style={styles.card}>
              <h2 style={styles.sectionTitle}>Edit My Profile</h2>
              <div style={styles.profileEdit}>
                <Avatar profile={myProfile} large />
                <label style={styles.fieldLabel}>Profile Picture</label>
                <input type="file" accept="image/*" onChange={(event) => setAvatarFile(event.target.files?.[0] || null)} />
                <label style={styles.fieldLabel}>Full Name</label>
                <input value={editName} onChange={(event) => setEditName(event.target.value)} style={styles.input} />
                <label style={styles.fieldLabel}>Bio</label>
                <textarea value={editBio} onChange={(event) => setEditBio(event.target.value)} style={styles.textarea} />
                <button disabled={busy} onClick={saveProfile} style={styles.primary}>
                  {busy ? "Saving..." : "Save Profile"}
                </button>
                <Link href={`/profile/${userId}`} style={styles.nameLink}>আমার প্রোফাইল দেখো →</Link>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function Avatar({ profile, large = false }: { profile?: Profile | null; large?: boolean }) {
  const size = large ? 100 : 44;

  if (profile?.avatar_url) {
    return (
      <img
        src={profile.avatar_url}
        alt={profile.full_name || "Profile"}
        style={{ width: size, height: size, borderRadius: "50%", objectFit: "cover" }}
      />
    );
  }

  return (
    <div style={{
      width: size,
      height: size,
      borderRadius: "50%",
      background: "#dbeafe",
      color: "#1d4ed8",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontWeight: 700,
      fontSize: large ? 36 : 18,
      flexShrink: 0,
    }}>
      {profile?.full_name?.charAt(0)?.toUpperCase() || "U"}
    </div>
  );
}

function tabStyle(active: boolean): React.CSSProperties {
  return {
    ...styles.sideButton,
    background: active ? "#e8f1ff" : "transparent",
    color: active ? "#1769d2" : "#202124",
  };
}

const styles: Record<string, React.CSSProperties> = {
  page: { minHeight: "100vh", background: "#f0f2f5", color: "#202124" },
  header: { height: 64, background: "#fff", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 5%", boxShadow: "0 1px 5px #0001", position: "sticky", top: 0, zIndex: 5 },
  logo: { color: "#1877f2", fontSize: 27, fontWeight: 800, textDecoration: "none" },
  headerRight: { display: "flex", alignItems: "center", gap: 16 },
  headerProfile: { color: "#1877f2", textDecoration: "none", fontWeight: 600 },
  logout: { border: 0, background: "#e4e6eb", padding: "9px 14px", borderRadius: 7, cursor: "pointer" },
  layout: { maxWidth: 1200, margin: "22px auto", padding: "0 14px", display: "grid", gridTemplateColumns: "230px minmax(0, 1fr)", gap: 20, alignItems: "start" },
  sidebar: { background: "#fff", borderRadius: 12, padding: 12, display: "flex", flexDirection: "column", gap: 5, position: "sticky", top: 80 },
  sideButton: { border: 0, borderRadius: 8, padding: "13px 12px", textAlign: "left", cursor: "pointer", fontWeight: 600, fontSize: 14 },
  main: { minWidth: 0 },
  center: { minHeight: "70vh", display: "grid", placeItems: "center", fontSize: 18 },
  card: { background: "#fff", borderRadius: 12, padding: 18, marginBottom: 16, boxShadow: "0 1px 4px #0000000d" },
  sectionTitle: { margin: "0 0 16px", fontSize: 21 },
  subTitle: { margin: "22px 0 10px", fontSize: 16 },
  textarea: { width: "100%", minHeight: 90, resize: "vertical", border: "1px solid #ccd0d5", borderRadius: 8, padding: 12, font: "inherit", boxSizing: "border-box" },
  input: { flex: 1, minWidth: 0, border: "1px solid #ccd0d5", borderRadius: 20, padding: "10px 14px", font: "inherit" },
  row: { display: "flex", gap: 9, alignItems: "center", marginTop: 12 },
  primary: { background: "#1877f2", color: "#fff", border: 0, borderRadius: 7, padding: "11px 18px", fontWeight: 700, cursor: "pointer" },
  smallPrimary: { background: "#1877f2", color: "#fff", border: 0, borderRadius: 7, padding: "8px 12px", cursor: "pointer", whiteSpace: "nowrap" },
  secondary: { background: "#e4e6eb", color: "#202124", border: 0, borderRadius: 7, padding: "8px 12px", cursor: "pointer" },
  smallDanger: { background: "#fee2e2", color: "#b91c1c", border: 0, borderRadius: 7, padding: "8px 12px", cursor: "pointer" },
  postAuthor: { display: "flex", alignItems: "center", gap: 11 },
  nameLink: { color: "#1877f2", textDecoration: "none", fontWeight: 700 },
  muted: { color: "#65676b", fontSize: 12 },
  postContent: { whiteSpace: "pre-wrap", overflowWrap: "anywhere", lineHeight: 1.5 },
  postImage: { width: "100%", maxHeight: 560, objectFit: "contain", borderRadius: 9, background: "#f3f4f6" },
  postActions: { display: "flex", alignItems: "center", gap: 18, borderTop: "1px solid #eee", borderBottom: "1px solid #eee", padding: "10px 0", marginTop: 12 },
  actionButton: { border: 0, background: "transparent", cursor: "pointer", fontWeight: 600, color: "#444" },
  commentList: { display: "grid", gap: 8, margin: "12px 0" },
  comment: { display: "flex", flexWrap: "wrap", gap: 8, background: "#f0f2f5", borderRadius: 9, padding: 9, fontSize: 14 },
  personRow: { display: "flex", alignItems: "center", gap: 12, padding: "11px 0", borderBottom: "1px solid #eee", flexWrap: "wrap" },
  notice: { background: "#fff7d6", color: "#654d00", borderRadius: 8, padding: 12, marginBottom: 14, overflowWrap: "anywhere" },
  closeNotice: { float: "right", border: 0, background: "transparent", cursor: "pointer", fontSize: 18 },
  inboxLayout: { display: "grid", gridTemplateColumns: "minmax(140px, 0.8fr) minmax(0, 1.5fr)", gap: 12, minHeight: 420 },
  chatList: { borderRight: "1px solid #eee", paddingRight: 8, display: "flex", flexDirection: "column", gap: 7 },
  chatItem: { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 5, border: 0, background: "#f7f8fa", borderRadius: 9, padding: 10, cursor: "pointer", textAlign: "left" },
  chatSelected: { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 5, border: 0, background: "#e8f1ff", borderRadius: 9, padding: 10, cursor: "pointer", textAlign: "left" },
  chatWindow: { minWidth: 0, display: "flex", flexDirection: "column" },
  chatTop: { display: "flex", alignItems: "center", gap: 10, paddingBottom: 10, borderBottom: "1px solid #eee" },
  messageList: { flex: 1, maxHeight: 350, overflowY: "auto", display: "flex", flexDirection: "column", gap: 9, padding: "12px 3px" },
  myMessage: { alignSelf: "flex-end", background: "#dbeafe", padding: 10, borderRadius: 12, maxWidth: "85%", overflowWrap: "anywhere" },
  theirMessage: { alignSelf: "flex-start", background: "#f0f2f5", padding: 10, borderRadius: 12, maxWidth: "85%", overflowWrap: "anywhere" },
  emptyChat: { flex: 1, display: "grid", placeItems: "center", color: "#65676b" },
  profileEdit: { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 12 },
  fieldLabel: { fontWeight: 700, marginTop: 5 },
};