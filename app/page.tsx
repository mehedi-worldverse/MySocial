"use client";

import {
  useCallback,
  useEffect,
  useState,
} from "react";

import type {
  ChangeEvent,
  FormEvent,
} from "react";

import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import type { User } from "@supabase/supabase-js";

type Profile = {
  id: string;
  full_name: string | null;
  bio: string | null;
  avatar_url: string | null;
};

type Post = {
  id: number;
  user_id: string;
  content: string;
  image_url: string | null;
  created_at: string;
  profile?: Profile;
};

type Message = {
  id: number;
  sender_id: string;
  recipient_id: string;
  content: string;
  created_at: string;
  read_at: string | null;
};


export default function Home() {
  const router = useRouter();

  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);

  const [profileName, setProfileName] = useState("");
  const [bio, setBio] = useState("");

  const [posts, setPosts] = useState<Post[]>([]);
  const [likedPostIds, setLikedPostIds] = useState<number[]>([]);
  const [likeCounts, setLikeCounts] = useState<Record<number, number>>({});

  const [commentsByPost, setCommentsByPost] =
    useState<Record<number, Comment[]>>({});

  const [commentDrafts, setCommentDrafts] =
    useState<Record<number, string>>({});

  const [expandedComments, setExpandedComments] =
    useState<number[]>([]);

  const [commentLoadingPost, setCommentLoadingPost] =
    useState<number | null>(null);

  const [postContent, setPostContent] = useState("");
  const [postImage, setPostImage] = useState<File | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isPosting, setIsPosting] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const [messageTarget, setMessageTarget] =
    useState<Profile | null>(null);

  const [messages, setMessages] = useState<Message[]>([]);
  const [messageDraft, setMessageDraft] = useState("");

  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isSendingMessage, setIsSendingMessage] = useState(false);

  const [inboxOpen, setInboxOpen] = useState(false);
  const [messageContacts, setMessageContacts] = useState<Profile[]>([]);
  const [isLoadingInbox, setIsLoadingInbox] = useState(false);

  // =========================================
  // LOAD USER PROFILE AND POSTS
  // =========================================

  const loadUserData = useCallback(async (currentUser: User) => {
    setIsLoading(true);

    try {
      const { data: profileData, error: profileError } =
        await supabase
          .from("profiles")
          .select("id,full_name,bio,avatar_url")
          .eq("id", currentUser.id)
          .maybeSingle();

      if (profileError) {
        console.error("Profile load:", profileError.message);
      }

      let currentProfile = profileData as Profile | null;

      if (!currentProfile) {
        const { data, error } = await supabase
          .from("profiles")
          .upsert({
            id: currentUser.id,
            full_name:
              currentUser.user_metadata?.full_name ||
              currentUser.email?.split("@")[0] ||
              "MySocial User",
          })
          .select("id,full_name,bio,avatar_url")
          .single();

        if (error) {
          console.error("Profile create:", error.message);
        } else {
          currentProfile = data as Profile;
        }
      }

      if (currentProfile) {
        setProfile(currentProfile);
        setProfileName(currentProfile.full_name || "");
        setBio(currentProfile.bio || "");
      }

      // Load posts
      const { data: postRows, error: postError } =
        await supabase
          .from("posts")
          .select("id,user_id,content,image_url,created_at")
          .order("created_at", { ascending: false });

      if (postError) {
        console.error("Posts load:", postError.message);
        alert("Could not load posts: " + postError.message);
        return;
      }

      const rows = (postRows || []) as Post[];

      const userIds = [
        ...new Set([
          currentUser.id,
          ...rows.map((post) => post.user_id),
        ]),
      ];

      const profilesById: Record<string, Profile> = {};

      if (userIds.length > 0) {
        const { data: profileRows, error } = await supabase
          .from("profiles")
          .select("id,full_name,bio,avatar_url")
          .in("id", userIds);

        if (error) {
          console.error("Post profiles:", error.message);
        }

        for (const item of (profileRows || []) as Profile[]) {
          profilesById[item.id] = item;
        }
      }

      setPosts(
        rows.map((post) => ({
          ...post,
          profile: profilesById[post.user_id],
        }))
      );

      const postIds = rows.map((post) => post.id);

      if (postIds.length === 0) {
        setLikeCounts({});
        setLikedPostIds([]);
        setCommentsByPost({});
        return;
      }

      // Load likes
      const { data: likesData, error: likesError } =
        await supabase
          .from("likes")
          .select("post_id,user_id")
          .in("post_id", postIds);

      if (likesError) {
        console.error("Likes load:", likesError.message);
      }

      const counts: Record<number, number> = {};
      const mine: number[] = [];

      for (const like of likesData || []) {
        counts[like.post_id] =
          (counts[like.post_id] || 0) + 1;

        if (like.user_id === currentUser.id) {
          mine.push(like.post_id);
        }
      }

      setLikeCounts(counts);
      setLikedPostIds(mine);

      // Load comments
      const { data: commentRows, error: commentsError } =
        await supabase
          .from("comments")
          .select("id,post_id,user_id,content,created_at")
          .in("post_id", postIds)
          .order("created_at", { ascending: true });

      if (commentsError) {
        console.error("Comments load:", commentsError.message);
      }

      const commentUserIds = [
        ...new Set((commentRows || []).map((c) => c.user_id)),
      ];

      const commentProfiles: Record<string, Profile> = {};

      if (commentUserIds.length > 0) {
        const { data: profileRows, error } = await supabase
          .from("profiles")
          .select("id,full_name,bio,avatar_url")
          .in("id", commentUserIds);

        if (error) {
          console.error("Comment profiles:", error.message);
        }

        for (const item of (profileRows || []) as Profile[]) {
          commentProfiles[item.id] = item;
        }
      }

      const grouped: Record<number, Comment[]> = {};

      for (const comment of (commentRows || []) as Comment[]) {
        if (!grouped[comment.post_id]) {
          grouped[comment.post_id] = [];
        }

        grouped[comment.post_id].push({
          ...comment,
          profile: commentProfiles[comment.user_id],
        });
      }

      setCommentsByPost(grouped);
    } catch (error) {
      console.error("Load user data error:", error);
      alert("Something went wrong while loading your feed.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  // =========================================
  // AUTH
  // =========================================

  useEffect(() => {
    let active = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;

      if (!session) {
        setUser(null);
        setIsLoading(false);
        router.replace("/login");
        return;
      }

      setUser(session.user);

      // Avoid doing Supabase queries directly inside auth callback
      setTimeout(() => {
        if (active) {
          void loadUserData(session.user);
        }
      }, 0);
    });

    async function checkSession() {
      const { data, error } = await supabase.auth.getSession();

      if (!active) return;

      if (error || !data.session) {
        setIsLoading(false);
        router.replace("/login");
        return;
      }

      setUser(data.session.user);
      await loadUserData(data.session.user);
    }

    void checkSession();

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [router, loadUserData]);

  // =========================================
  // LOGOUT
  // =========================================

  async function handleLogout() {
    setIsLoggingOut(true);

    const { error } = await supabase.auth.signOut();

    if (error) {
      alert("Logout failed: " + error.message);
      setIsLoggingOut(false);
      return;
    }

    router.replace("/login");
    router.refresh();
  }

  // =========================================
  // SAVE PROFILE
  // =========================================

  async function handleSaveProfile() {
    if (!user) return;

    const name = profileName.trim();

    if (!name) {
      alert("Please enter your name.");
      return;
    }

    setIsSavingProfile(true);

    try {
      const { data, error } = await supabase
        .from("profiles")
        .update({
          full_name: name,
          bio: bio.trim(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", user.id)
        .select("id,full_name,bio,avatar_url")
        .single();

      if (error) {
        alert("Profile update failed: " + error.message);
        return;
      }

      setProfile(data as Profile);
      alert("Profile updated!");
    } finally {
      setIsSavingProfile(false);
    }
  }

  // =========================================
  // AVATAR UPLOAD
  // =========================================

  async function handleAvatarUpload(
    event: ChangeEvent<HTMLInputElement>
  ) {
    if (!user) return;

    const file = event.target.files?.[0];

    if (!file) return;

    if (
      !file.type.startsWith("image/") ||
      file.size > 5 * 1024 * 1024
    ) {
      alert("Choose an image smaller than 5 MB.");
      event.target.value = "";
      return;
    }

    setIsUploadingAvatar(true);

    try {
      const path =
        `${user.id}/${Date.now()}-${file.name.replace(
          /[^a-zA-Z0-9.-]/g,
          "_"
        )}`;

      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(path, file, {
          upsert: true,
          contentType: file.type,
        });

      if (uploadError) {
        alert("Avatar upload failed: " + uploadError.message);
        return;
      }

      const avatarUrl = supabase.storage
        .from("avatars")
        .getPublicUrl(path).data.publicUrl;

      const { data, error } = await supabase
        .from("profiles")
        .update({ avatar_url: avatarUrl })
        .eq("id", user.id)
        .select("id,full_name,bio,avatar_url")
        .single();

      if (error) {
        alert("Profile photo update failed: " + error.message);
        return;
      }

      setProfile(data as Profile);
      alert("Profile photo updated!");
    } finally {
      setIsUploadingAvatar(false);
      event.target.value = "";
    }
  }

  // =========================================
  // CREATE POST
  // =========================================

  async function handleCreatePost(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!user) return;

    if (!postContent.trim() && !postImage) {
      alert("Write something or select a photo.");
      return;
    }

    setIsPosting(true);

    try {
      let imageUrl: string | null = null;

      if (postImage) {
        if (
          !postImage.type.startsWith("image/") ||
          postImage.size > 10 * 1024 * 1024
        ) {
          alert("Choose an image smaller than 10 MB.");
          return;
        }

        const path =
          `${user.id}/${Date.now()}-${postImage.name.replace(
            /[^a-zA-Z0-9.-]/g,
            "_"
          )}`;

        const { error: uploadError } = await supabase.storage
          .from("post-images")
          .upload(path, postImage, {
            upsert: true,
            contentType: postImage.type,
          });

        if (uploadError) {
          alert("Image upload failed: " + uploadError.message);
          return;
        }

        imageUrl = supabase.storage
          .from("post-images")
          .getPublicUrl(path).data.publicUrl;
      }

      const { error } = await supabase
        .from("posts")
        .insert({
          user_id: user.id,
          content: postContent.trim(),
          image_url: imageUrl,
        });

      if (error) {
        alert("Post failed: " + error.message);
        return;
      }

      setPostContent("");
      setPostImage(null);

      await loadUserData(user);
    } finally {
      setIsPosting(false);
    }
  }

  // =========================================
  // DELETE POST
  // =========================================

  async function handleDeletePost(postId: number) {
    if (!user) return;

    if (!confirm("Delete this post?")) return;

    const { error } = await supabase
      .from("posts")
      .delete()
      .eq("id", postId)
      .eq("user_id", user.id);

    if (error) {
      alert("Delete failed: " + error.message);
      return;
    }

    setPosts((current) =>
      current.filter((post) => post.id !== postId)
    );
  }

  // =========================================
  // LIKE / UNLIKE
  // =========================================

  async function handleToggleLike(postId: number) {
    if (!user) return;

    const liked = likedPostIds.includes(postId);

    if (liked) {
      const { error } = await supabase
        .from("likes")
        .delete()
        .eq("post_id", postId)
        .eq("user_id", user.id);

      if (error) {
        alert("Unlike failed: " + error.message);
        return;
      }

      setLikedPostIds((current) =>
        current.filter((id) => id !== postId)
      );

      setLikeCounts((current) => ({
        ...current,
        [postId]: Math.max(
          0,
          (current[postId] || 0) - 1
        ),
      }));
    } else {
      const { error } = await supabase
        .from("likes")
        .insert({
          post_id: postId,
          user_id: user.id,
        });

      if (error) {
        if (error.code === "23505") {
          alert("You have already liked this post.");
        } else {
          alert("Like failed: " + error.message);
        }
        return;
      }

      setLikedPostIds((current) =>
        current.includes(postId)
          ? current
          : [...current, postId]
      );

      setLikeCounts((current) => ({
        ...current,
        [postId]: (current[postId] || 0) + 1,
      }));
    }
  }

  // =========================================
  // ADD COMMENT
  // =========================================

  async function handleAddComment(postId: number) {
    if (!user) return;

    const content = (commentDrafts[postId] || "").trim();

    if (!content) {
      alert("Write a comment first.");
      return;
    }

    setCommentLoadingPost(postId);

    try {
      const { data, error } = await supabase
        .from("comments")
        .insert({
          post_id: postId,
          user_id: user.id,
          content,
        })
        .select("id,post_id,user_id,content,created_at")
        .single();

      if (error) {
        alert("Comment failed: " + error.message);
        return;
      }

      const newComment: Comment = {
        ...(data as Comment),
        profile: profile || undefined,
      };

      setCommentsByPost((current) => ({
        ...current,
        [postId]: [
          ...(current[postId] || []),
          newComment,
        ],
      }));

      setCommentDrafts((current) => ({
        ...current,
        [postId]: "",
      }));
    } finally {
      setCommentLoadingPost(null);
    }
  }

  // =========================================
  // OPEN CONVERSATION
  // =========================================

  async function openMessages(target: Profile) {
    if (!user || target.id === user.id) return;

    setInboxOpen(false);
    setMessageTarget(target);
    setMessages([]);
    setMessageDraft("");
    setIsLoadingMessages(true);

    try {
      const { data, error } = await supabase
  .from("messages")
  .select("id,sender_id,recipient_id,content,created_at,read_at")
  .or(
    `and(sender_id.eq.${user.id},recipient_id.eq.${target.id}),and(sender_id.eq.${target.id},recipient_id.eq.${user.id})`
  )
  .order("created_at", { ascending: true });

      if (error) {
        console.error("Messages load:", error);
        alert("Messages could not load: " + error.message);
        return;
      }

      setMessages((data || []) as Message[]);
    } finally {
      setIsLoadingMessages(false);
    }
  }

  // =========================================
  // LOAD INBOX
  // =========================================

  async function handleOpenInbox() {
    if (!user) return;

    setInboxOpen(true);
    setMessageTarget(null);
    setIsLoadingInbox(true);

    try {
      const { data, error } = await supabase
        .from("messages")
        .select("sender_id,receiver_id")
        .or(
          `sender_id.eq.${user.id},receiver_id.eq.${user.id}`
        );

      if (error) {
        alert("Inbox failed: " + error.message);
        return;
      }

      const contactIds = [
        ...new Set(
          (data || [])
            .map((message) =>
              message.sender_id === user.id
                ? message.receiver_id
                : message.sender_id
            )
            .filter((id) => id !== user.id)
        ),
      ];

      if (contactIds.length === 0) {
        setMessageContacts([]);
        return;
      }

      const { data: profilesData, error: profileError } =
        await supabase
          .from("profiles")
          .select("id,full_name,bio,avatar_url")
          .in("id", contactIds);

      if (profileError) {
        alert("Contacts could not load: " + profileError.message);
        return;
      }

      setMessageContacts((profilesData || []) as Profile[]);
    } finally {
      setIsLoadingInbox(false);
    }
  }

  // =========================================
  // SEND MESSAGE
  // =========================================

  async function handleSendMessage(
  event: FormEvent<HTMLFormElement>
) {
  event.preventDefault();

  if (!user || !messageTarget) {
    alert("Please select a user to message.");
    return;
  }

  const content = messageDraft.trim();

  if (!content) {
    alert("Please write a message first.");
    return;
  }

  setIsSendingMessage(true);

  const { data, error } = await supabase
    .from("messages")
    .insert({
      sender_id: user.id,
      recipient_id: messageTarget.id,
      content: content,
    })
    .select("id,sender_id,recipient_id,content,created_at,read_at")
    .single();

  setIsSendingMessage(false);

  if (error) {
    console.error("Message send error:", error);
    alert("Message could not send: " + error.message);
    return;
  }

  if (!data) {
    alert("Message was not returned from database.");
    return;
  }

  setMessages((current) => [
    ...current,
    data as Message,
  ]);

  setMessageDraft("");
}

  // =========================================
  // UI
  // =========================================

  const userName =
    profile?.full_name ||
    user?.email?.split("@")[0] ||
    "MySocial User";

  const userAvatar = userName.charAt(0).toUpperCase();

  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 text-white">
        <p>Loading MySocial...</p>
      </main>
    );
  }

  if (!user) return null;

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      {/* NAVBAR */}
      <nav className="sticky top-0 z-20 border-b border-slate-800 bg-slate-950/95 px-4 py-4">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-blue-400">
            MySocial
          </h1>

          <input
            placeholder="Search MySocial..."
            className="hidden w-1/3 rounded-full bg-slate-800 px-5 py-3 text-sm outline-none sm:block"
          />

          <button
            onClick={handleOpenInbox}
            className="rounded-full bg-blue-600 px-4 py-2 font-semibold hover:bg-blue-500"
          >
            💬 Messages
          </button>

          <button
            onClick={handleLogout}
            disabled={isLoggingOut}
            className="rounded-full bg-red-600 px-5 py-2 font-semibold disabled:opacity-50"
          >
            {isLoggingOut ? "Logging out..." : "Logout"}
          </button>
        </div>
      </nav>

      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 md:grid-cols-4">
        {/* LEFT SIDEBAR */}
        <aside className="space-y-4 md:sticky md:top-24 md:self-start">
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-blue-500 to-purple-600 text-3xl font-bold">
              {profile?.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt="Profile"
                  className="h-full w-full object-cover"
                />
              ) : (
                userAvatar
              )}
            </div>

            <h2 className="mt-3 text-lg font-bold">
              {userName}
            </h2>

            <p className="break-all text-sm text-slate-400">
              {user.email}
            </p>

            <p className="mt-3 whitespace-pre-wrap text-sm text-slate-300">
              {profile?.bio || "No bio added yet."}
            </p>
          </div>

          {/* EDIT PROFILE */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="mb-3 font-bold">Edit Profile</h2>

            <label className="mb-2 block text-xs text-slate-400">
              Photo (max 5 MB)
            </label>

            <input
              type="file"
              accept="image/*"
              onChange={handleAvatarUpload}
              disabled={isUploadingAvatar}
              className="mb-3 block w-full text-xs"
            />

            <label className="mb-1 block text-xs text-slate-400">
              Full Name
            </label>

            <input
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              maxLength={80}
              className="mb-3 w-full rounded-xl bg-slate-800 p-3 text-sm outline-none"
            />

            <label className="mb-1 block text-xs text-slate-400">
              Bio
            </label>

            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={250}
              className="min-h-20 w-full rounded-xl bg-slate-800 p-3 text-sm outline-none"
            />

            <button
              onClick={handleSaveProfile}
              disabled={isSavingProfile}
              className="mt-3 w-full rounded-full bg-blue-600 p-2 font-semibold disabled:opacity-50"
            >
              {isSavingProfile ? "Saving..." : "Save Profile"}
            </button>
          </div>

          {/* MENU */}
          <div className="rounded-xl bg-slate-900 p-4">
            <h2 className="mb-3 font-bold">Menu</h2>

            <p className="rounded-lg bg-blue-600 p-3">
              🏠 Home
            </p>

            <button
              onClick={handleOpenInbox}
              className="mt-2 w-full rounded-lg bg-slate-800 p-3 text-left hover:bg-slate-700"
            >
              💬 Messages
            </button>

            <button
              onClick={handleLogout}
              className="mt-2 w-full rounded-lg bg-red-600 p-3 text-left font-semibold"
            >
              🚪 Logout
            </button>
          </div>
        </aside>

        {/* FEED */}
        <section className="space-y-6 md:col-span-2">
          <div className="rounded-2xl border border-slate-800 bg-gradient-to-r from-blue-900/40 to-purple-900/40 p-5">
            <h2 className="text-xl font-bold">
              Welcome back, {userName}! 👋
            </h2>

            <p className="mt-2 text-sm text-slate-300">
              Share your thoughts with MySocial.
            </p>
          </div>

          {/* CREATE POST */}
          <form
            onSubmit={handleCreatePost}
            className="rounded-2xl border border-slate-800 bg-slate-900 p-5"
          >
            <h2 className="mb-4 text-lg font-bold">
              Create a Post
            </h2>

            <textarea
              value={postContent}
              onChange={(e) => setPostContent(e.target.value)}
              maxLength={5000}
              placeholder="What's on your mind?"
              className="min-h-28 w-full resize-none rounded-xl bg-slate-800 p-4 outline-none"
            />

            <label className="mt-3 block text-sm text-slate-400">
              📷 Add Photo (max 10 MB)

              <input
                type="file"
                accept="image/*"
                onChange={(e) =>
                  setPostImage(e.target.files?.[0] || null)
                }
                className="mt-2 block w-full text-xs"
              />
            </label>

            {postImage && (
              <p className="mt-2 text-xs text-blue-400">
                {postImage.name}

                <button
                  type="button"
                  onClick={() => setPostImage(null)}
                  className="ml-3 text-red-400"
                >
                  Remove
                </button>
              </p>
            )}

            <div className="mt-4 flex justify-end">
              <button
                disabled={isPosting}
                className="rounded-full bg-blue-600 px-6 py-2 font-semibold disabled:opacity-50"
              >
                {isPosting ? "Publishing..." : "Post"}
              </button>
            </div>
          </form>

          {/* POSTS */}
          {posts.length === 0 ? (
            <div className="rounded-2xl bg-slate-900 p-8 text-center">
              No posts yet. Be the first!
            </div>
          ) : (
            posts.map((post) => {
              const author =
                post.profile || {
                  id: post.user_id,
                  full_name: "MySocial User",
                  bio: null,
                  avatar_url: null,
                };

              const authorName =
                author.full_name || "MySocial User";

              const isLiked =
                likedPostIds.includes(post.id);

              const comments =
                commentsByPost[post.id] || [];

              return (
                <article
                  key={post.id}
                  className="rounded-2xl border border-slate-800 bg-slate-900 p-5"
                >
                  {/* POST HEADER */}
                  <div className="mb-4 flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full bg-blue-600 font-bold">
                      {author.avatar_url ? (
                        <img
                          src={author.avatar_url}
                          alt={authorName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        authorName[0]?.toUpperCase()
                      )}
                    </div>

                    <div className="min-w-0">
                      <h3 className="font-bold">
                        {authorName}
                      </h3>

                      <p className="text-xs text-slate-500">
                        {new Date(post.created_at).toLocaleString()}
                      </p>
                    </div>

                    {post.user_id === user.id ? (
                      <button
                        onClick={() => handleDeletePost(post.id)}
                        className="ml-auto text-sm text-red-400"
                      >
                        Delete
                      </button>
                    ) : (
                      <button
                        onClick={() => openMessages(author)}
                        className="ml-auto rounded-full bg-blue-600 px-3 py-2 text-sm font-semibold hover:bg-blue-500"
                      >
                        ✉ Message
                      </button>
                    )}
                  </div>

                  {/* POST CONTENT */}
                  {post.content && (
                    <p className="mb-4 whitespace-pre-wrap leading-7 text-slate-200">
                      {post.content}
                    </p>
                  )}

                  {post.image_url && (
                    <img
                      src={post.image_url}
                      alt="Post"
                      className="mb-4 max-h-[500px] w-full rounded-xl object-contain"
                    />
                  )}

                  {/* LIKE AND COMMENT BUTTONS */}
                  <div className="border-t border-slate-800 pt-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <button
                        onClick={() => handleToggleLike(post.id)}
                        className={`font-semibold ${
                          isLiked
                            ? "text-blue-400"
                            : "text-slate-400 hover:text-blue-400"
                        }`}
                      >
                        👍 {isLiked ? "Liked" : "Like"} (
                        {likeCounts[post.id] || 0})
                      </button>

                      <button
                        onClick={() =>
                          setExpandedComments((current) =>
                            current.includes(post.id)
                              ? current.filter(
                                  (id) => id !== post.id
                                )
                              : [...current, post.id]
                          )
                        }
                        className="font-semibold text-slate-400 hover:text-blue-400"
                      >
                        💬 Comment ({comments.length})
                      </button>

                      {post.user_id !== user.id && (
                        <button
                          onClick={() => openMessages(author)}
                          className="font-semibold text-blue-400 hover:text-blue-300"
                        >
                          ✉ Message
                        </button>
                      )}
                    </div>

                    {/* COMMENTS */}
                    {expandedComments.includes(post.id) && (
                      <div className="mt-4 space-y-3">
                        {comments.map((comment) => (
                          <div
                            key={comment.id}
                            className="rounded-lg bg-slate-800 p-3"
                          >
                            <p className="text-sm font-bold">
                              {comment.profile?.full_name ||
                                "MySocial User"}
                            </p>

                            <p className="mt-1 whitespace-pre-wrap text-sm text-slate-200">
                              {comment.content}
                            </p>

                            <p className="mt-1 text-xs text-slate-500">
                              {new Date(
                                comment.created_at
                              ).toLocaleString()}
                            </p>
                          </div>
                        ))}

                        <form
                          onSubmit={(event) => {
                            event.preventDefault();
                            void handleAddComment(post.id);
                          }}
                          className="flex gap-2"
                        >
                          <input
                            value={commentDrafts[post.id] || ""}
                            onChange={(e) =>
                              setCommentDrafts((current) => ({
                                ...current,
                                [post.id]: e.target.value,
                              }))
                            }
                            placeholder="Write a comment..."
                            maxLength={2000}
                            className="min-w-0 flex-1 rounded-full bg-slate-800 px-4 py-2 outline-none"
                          />

                          <button
                            disabled={
                              commentLoadingPost === post.id
                            }
                            className="rounded-full bg-blue-600 px-4 py-2 font-semibold disabled:opacity-50"
                          >
                            {commentLoadingPost === post.id
                              ? "Sending..."
                              : "Send"}
                          </button>
                        </form>
                      </div>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </section>

        {/* RIGHT SIDEBAR */}
        <aside className="hidden lg:block">
          <div className="sticky top-24 rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="mb-4 text-lg font-bold">
              Trending
            </h2>

            <div className="space-y-4 text-sm">
              <p>
                <span className="text-slate-500">
                  Trending topic
                </span>
                <br />
                <b>#MySocial</b>
              </p>

              <p>
                <span className="text-slate-500">
                  Trending topic
                </span>
                <br />
                <b>#Technology</b>
              </p>

              <p>
                <span className="text-slate-500">
                  Trending topic
                </span>
                <br />
                <b>#Community</b>
              </p>
            </div>
          </div>
        </aside>
      </div>

      {/* =====================================
          INBOX / MESSAGE MODAL
      ===================================== */}

      {(inboxOpen || messageTarget) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3">
          <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl border border-slate-700 bg-slate-900 p-4">
            {/* MODAL HEADER */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="font-bold">
                {messageTarget
                  ? `Message ${
                      messageTarget.full_name || "User"
                    }`
                  : "Messages / Inbox"}
              </h2>

              <button
                onClick={() => {
                  setMessageTarget(null);
                  setInboxOpen(false);
                  setMessages([]);
                  setMessageDraft("");
                }}
                className="text-xl text-slate-400"
              >
                ✕
              </button>
            </div>

            {/* INBOX CONTACTS */}
            {inboxOpen && !messageTarget && (
              <div className="flex-1 overflow-y-auto py-4">
                {isLoadingInbox ? (
                  <p className="text-center text-slate-400">
                    Loading inbox...
                  </p>
                ) : messageContacts.length === 0 ? (
                  <p className="text-center text-sm text-slate-500">
                    No conversations yet. Visit a post and
                    press Message to start a conversation.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {messageContacts.map((contact) => (
                      <button
                        key={contact.id}
                        onClick={() => openMessages(contact)}
                        className="flex w-full items-center gap-3 rounded-xl bg-slate-800 p-3 text-left hover:bg-slate-700"
                      >
                        <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-blue-600 font-bold">
                          {contact.avatar_url ? (
                            <img
                              src={contact.avatar_url}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            contact.full_name?.[0]?.toUpperCase() ||
                            "U"
                          )}
                        </div>

                        <span className="font-semibold">
                          {contact.full_name || "MySocial User"}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* CHAT */}
            {messageTarget && (
              <>
                <div className="min-h-48 flex-1 space-y-3 overflow-y-auto py-4">
                  {isLoadingMessages ? (
                    <p className="text-center text-slate-400">
                      Loading messages...
                    </p>
                  ) : messages.length === 0 ? (
                    <p className="text-center text-sm text-slate-500">
                      No messages yet. Say hello!
                    </p>
                  ) : (
                    messages.map((message) => (
                      <div
                        key={message.id}
                        className={`flex ${
                          message.sender_id === user.id
                            ? "justify-end"
                            : "justify-start"
                        }`}
                      >
                        <div
                          className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm ${
                            message.sender_id === user.id
                              ? "bg-blue-600"
                              : "bg-slate-800"
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">
                            {message.content}
                          </p>

                          <p className="mt-1 text-[10px] opacity-60">
                            {new Date(
                              message.created_at
                            ).toLocaleString()}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* SEND MESSAGE FORM */}
                <form
                  onSubmit={handleSendMessage}
                  className="flex gap-2 border-t border-slate-800 pt-3"
                >
                  <input
                    value={messageDraft}
                    onChange={(e) =>
                      setMessageDraft(e.target.value)
                    }
                    placeholder="Write a message..."
                    maxLength={4000}
                    className="min-w-0 flex-1 rounded-full bg-slate-800 px-4 py-2 outline-none"
                  />

                  <button
                    disabled={
                      isSendingMessage ||
                      !messageDraft.trim()
                    }
                    className="rounded-full bg-blue-600 px-4 py-2 font-semibold disabled:opacity-50"
                  >
                    {isSendingMessage
                      ? "Sending..."
                      : "Send"}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
}