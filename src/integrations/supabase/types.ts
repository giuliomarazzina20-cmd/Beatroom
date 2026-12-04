export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      beat_comments: {
        Row: {
          beat_id: string
          body: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          beat_id: string
          body: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          beat_id?: string
          body?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "beat_comments_beat_id_fkey"
            columns: ["beat_id"]
            isOneToOne: false
            referencedRelation: "beats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beat_comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      beat_counter_events: {
        Row: {
          beat_id: string
          event_key: string
          kind: string
        }
        ComputedFields: never
        Insert: {
          beat_id: string
          event_key: string
          kind: string
        }
        Update: {
          beat_id?: string
          event_key?: string
          kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "beat_counter_events_beat_id_fkey"
            columns: ["beat_id"]
            isOneToOne: false
            referencedRelation: "beats"
            referencedColumns: ["id"]
          },
        ]
      }
      beat_ratings: {
        Row: {
          beat_id: string
          created_at: string
          id: string
          rating: number
          reviewer_id: string
          session_id: string | null
        }
        ComputedFields: never
        Insert: {
          beat_id: string
          created_at?: string
          id?: string
          rating: number
          reviewer_id: string
          session_id?: string | null
        }
        Update: {
          beat_id?: string
          created_at?: string
          id?: string
          rating?: number
          reviewer_id?: string
          session_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "beat_ratings_beat_id_fkey"
            columns: ["beat_id"]
            isOneToOne: false
            referencedRelation: "beats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beat_ratings_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      beatroom_invites: {
        Row: {
          bars: number
          beat_key: string
          created_at: string
          expires_at: string
          id: string
          recipient_id: string
          room_id: string
          sender_id: string
          status: string
          turn_on: boolean
        }
        ComputedFields: never
        Insert: {
          bars?: number
          beat_key: string
          created_at?: string
          expires_at?: string
          id?: string
          recipient_id: string
          room_id: string
          sender_id: string
          status?: string
          turn_on?: boolean
        }
        Update: {
          bars?: number
          beat_key?: string
          created_at?: string
          expires_at?: string
          id?: string
          recipient_id?: string
          room_id?: string
          sender_id?: string
          status?: string
          turn_on?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "beatroom_invites_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beatroom_invites_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      beats: {
        Row: {
          audio_mime_type: string | null
          audio_path: string | null
          bpm: number
          cover_url: string | null
          created_at: string
          description: string
          duration_secs: number
          file_name: string
          file_size: number | null
          genre: string
          hashtags: string[]
          id: string
          mood: string
          plays: number
          producer_id: string
          saves: number
          source_type: string
          title: string
          updated_at: string
          uses: number
        }
        ComputedFields: never
        Insert: {
          audio_mime_type?: string | null
          audio_path?: string | null
          bpm: number
          cover_url?: string | null
          created_at?: string
          description?: string
          duration_secs?: number
          file_name?: string
          file_size?: number | null
          genre: string
          hashtags?: string[]
          id?: string
          mood?: string
          plays?: number
          producer_id: string
          saves?: number
          source_type?: string
          title: string
          updated_at?: string
          uses?: number
        }
        Update: {
          audio_mime_type?: string | null
          audio_path?: string | null
          bpm?: number
          cover_url?: string | null
          created_at?: string
          description?: string
          duration_secs?: number
          file_name?: string
          file_size?: number | null
          genre?: string
          hashtags?: string[]
          id?: string
          mood?: string
          plays?: number
          producer_id?: string
          saves?: number
          source_type?: string
          title?: string
          updated_at?: string
          uses?: number
        }
        Relationships: [
          {
            foreignKeyName: "beats_producer_id_fkey"
            columns: ["producer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      close_friends: {
        Row: {
          created_at: string
          member_id: string
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          member_id: string
          owner_id: string
        }
        Update: {
          created_at?: string
          member_id?: string
          owner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "close_friends_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "close_friends_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      demo_accounts: {
        Row: {
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "demo_accounts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dm_conversations: {
        Row: {
          created_at: string
          id: string
          last_message_at: string | null
          last_preview: string | null
          last_sender: string | null
          last_seq: number | null
          user_a: string
          user_b: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_message_at?: string | null
          last_preview?: string | null
          last_sender?: string | null
          last_seq?: number | null
          user_a: string
          user_b: string
        }
        Update: {
          created_at?: string
          id?: string
          last_message_at?: string | null
          last_preview?: string | null
          last_sender?: string | null
          last_seq?: number | null
          user_a?: string
          user_b?: string
        }
        Relationships: [
          {
            foreignKeyName: "dm_conversations_user_a_fkey"
            columns: ["user_a"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dm_conversations_user_b_fkey"
            columns: ["user_b"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dm_group_members: {
        Row: {
          group_id: string
          joined_at: string
          last_read_seq: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          joined_at?: string
          last_read_seq?: number
          user_id: string
        }
        Update: {
          group_id?: string
          joined_at?: string
          last_read_seq?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dm_group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "dm_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dm_group_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dm_group_messages: {
        Row: {
          body: string
          created_at: string
          group_id: string
          id: string
          kind: string
          sender_id: string | null
          seq: number
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          group_id: string
          id: string
          kind?: string
          sender_id?: string | null
          seq?: number
        }
        Update: {
          body?: string
          created_at?: string
          group_id?: string
          id?: string
          kind?: string
          sender_id?: string | null
          seq?: number
        }
        Relationships: [
          {
            foreignKeyName: "dm_group_messages_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "dm_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dm_group_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dm_groups: {
        Row: {
          created_at: string
          created_by: string
          id: string
          last_message_at: string
          last_preview: string | null
          last_sender: string | null
          last_seq: number
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id: string
          last_message_at?: string
          last_preview?: string | null
          last_sender?: string | null
          last_seq?: number
          name: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          last_message_at?: string
          last_preview?: string | null
          last_sender?: string | null
          last_seq?: number
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "dm_groups_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dm_media_operations: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          filename: string
          id: string
          kind: string
          mime: string
          path: string
          recipient_id: string
          sender_id: string
          size: number
          status: string
        }
        ComputedFields: never
        Insert: {
          body: string
          conversation_id: string
          created_at?: string
          filename: string
          id: string
          kind: string
          mime: string
          path: string
          recipient_id: string
          sender_id: string
          size: number
          status?: string
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          filename?: string
          id?: string
          kind?: string
          mime?: string
          path?: string
          recipient_id?: string
          sender_id?: string
          size?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "dm_media_operations_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "dm_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dm_media_operations_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dm_media_operations_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dm_messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          id: string
          kind: string
          media_duration: number | null
          media_height: number | null
          media_mime: string | null
          media_path: string | null
          media_size: number | null
          media_width: number | null
          sender_id: string
          seq: number
          story_id: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          conversation_id: string
          created_at?: string
          id: string
          kind?: string
          media_duration?: number | null
          media_height?: number | null
          media_mime?: string | null
          media_path?: string | null
          media_size?: number | null
          media_width?: number | null
          sender_id: string
          seq?: number
          story_id?: string | null
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          id?: string
          kind?: string
          media_duration?: number | null
          media_height?: number | null
          media_mime?: string | null
          media_path?: string | null
          media_size?: number | null
          media_width?: number | null
          sender_id?: string
          seq?: number
          story_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dm_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "dm_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dm_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dm_reads: {
        Row: {
          conversation_id: string
          last_read_seq: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          last_read_seq?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          conversation_id?: string
          last_read_seq?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dm_reads_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "dm_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dm_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      follows: {
        Row: {
          created_at: string
          follower_id: string
          following_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          follower_id: string
          following_id: string
          id?: string
        }
        Update: {
          created_at?: string
          follower_id?: string
          following_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follows_following_id_fkey"
            columns: ["following_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      freel_events: {
        Row: {
          actor_id: string
          created_at: string
          freestyle_id: string
          id: string
          kind: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          freestyle_id: string
          id?: string
          kind: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          freestyle_id?: string
          id?: string
          kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "freel_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "freel_events_freestyle_id_fkey"
            columns: ["freestyle_id"]
            isOneToOne: false
            referencedRelation: "freestyles"
            referencedColumns: ["id"]
          },
        ]
      }
      freestyle_comments: {
        Row: {
          body: string
          created_at: string
          freestyle_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          freestyle_id: string
          id: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          freestyle_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "freestyle_comments_freestyle_id_fkey"
            columns: ["freestyle_id"]
            isOneToOne: false
            referencedRelation: "freestyles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "freestyle_comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      freestyle_likes: {
        Row: {
          created_at: string
          freestyle_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          freestyle_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          freestyle_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "freestyle_likes_freestyle_id_fkey"
            columns: ["freestyle_id"]
            isOneToOne: false
            referencedRelation: "freestyles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "freestyle_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      freestyle_time_segments: {
        Row: {
          ended_at: string
          id: string
          room_id: string
          seconds: number
          started_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ended_at: string
          id?: string
          room_id: string
          seconds: number
          started_at: string
          user_id: string
        }
        Update: {
          ended_at?: string
          id?: string
          room_id?: string
          seconds?: number
          started_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "freestyle_time_segments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      freestyles: {
        Row: {
          audio_mime: string | null
          audio_path: string | null
          beat_key: string
          caption: string
          cover_url: string | null
          created_at: string
          hashtags: string[]
          id: string
          participant_ids: string[]
          participants: string[]
          preview_start: number | null
          secs: number
          thumb_url: string | null
          title: string
          user_id: string
          visibility: string
          word_cues: Json | null
        }
        ComputedFields: never
        Insert: {
          audio_mime?: string | null
          audio_path?: string | null
          beat_key: string
          caption?: string
          cover_url?: string | null
          created_at?: string
          hashtags?: string[]
          id: string
          participant_ids?: string[]
          participants?: string[]
          preview_start?: number | null
          secs?: number
          thumb_url?: string | null
          title: string
          user_id: string
          visibility?: string
          word_cues?: Json | null
        }
        Update: {
          audio_mime?: string | null
          audio_path?: string | null
          beat_key?: string
          caption?: string
          cover_url?: string | null
          created_at?: string
          hashtags?: string[]
          id?: string
          participant_ids?: string[]
          participants?: string[]
          preview_start?: number | null
          secs?: number
          thumb_url?: string | null
          title?: string
          user_id?: string
          visibility?: string
          word_cues?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "freestyles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      internal_push_token: {
        Row: {
          id: number
          token: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          token?: string
        }
        Update: {
          id?: number
          token?: string
        }
        Relationships: []
      }
      live_sessions: {
        Row: {
          beat_key: string
          heartbeat_at: string
          host_id: string
          participant_ids: string[]
          participants: string[]
          room_id: string
          started_at: string
          title: string
          viewer_count: number
          visibility: string
        }
        ComputedFields: never
        Insert: {
          beat_key: string
          heartbeat_at?: string
          host_id: string
          participant_ids?: string[]
          participants?: string[]
          room_id: string
          started_at?: string
          title?: string
          viewer_count?: number
          visibility?: string
        }
        Update: {
          beat_key?: string
          heartbeat_at?: string
          host_id?: string
          participant_ids?: string[]
          participants?: string[]
          room_id?: string
          started_at?: string
          title?: string
          viewer_count?: number
          visibility?: string
        }
        Relationships: []
      }
      notification_preferences: {
        Row: {
          beat_ratings: boolean
          followed_producer_new_beats: boolean
          freestyle_invites: boolean
          push_enabled: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          beat_ratings?: boolean
          followed_producer_new_beats?: boolean
          freestyle_invites?: boolean
          push_enabled?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          beat_ratings?: boolean
          followed_producer_new_beats?: boolean
          freestyle_invites?: boolean
          push_enabled?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          actor_id: string | null
          body: string
          created_at: string
          entity_id: string | null
          id: string
          pushed_at: string | null
          read: boolean
          recipient_id: string
          title: string
          type: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          body?: string
          created_at?: string
          entity_id?: string | null
          id?: string
          pushed_at?: string | null
          read?: boolean
          recipient_id: string
          title: string
          type: string
        }
        Update: {
          actor_id?: string | null
          body?: string
          created_at?: string
          entity_id?: string | null
          id?: string
          pushed_at?: string | null
          read?: boolean
          recipient_id?: string
          title?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string
          city: string
          created_at: string
          display_name: string
          freestyle_minutes: number
          freestyle_seconds: number
          genres: string[]
          id: string
          instagram: string
          role: Database["public"]["Enums"]["user_role"]
          username: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string
          city?: string
          created_at?: string
          display_name: string
          freestyle_minutes?: number
          freestyle_seconds?: number
          genres?: string[]
          id: string
          instagram?: string
          role?: Database["public"]["Enums"]["user_role"]
          username: string
        }
        Update: {
          avatar_url?: string | null
          bio?: string
          city?: string
          created_at?: string
          display_name?: string
          freestyle_minutes?: number
          freestyle_seconds?: number
          genres?: string[]
          id?: string
          instagram?: string
          role?: Database["public"]["Enums"]["user_role"]
          username?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          is_active: boolean
          last_used_at: string | null
          p256dh: string
          platform: string | null
          updated_at: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          is_active?: boolean
          last_used_at?: string | null
          p256dh: string
          platform?: string | null
          updated_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          is_active?: boolean
          last_used_at?: string | null
          p256dh?: string
          platform?: string | null
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      saved_beats: {
        Row: {
          beat_key: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          beat_key: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          beat_key?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_beats_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      session_presence: {
        Row: {
          last_seen: string
          room_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_seen?: string
          room_id: string
          user_id: string
        }
        Update: {
          last_seen?: string
          room_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_presence_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      stories: {
        Row: {
          audience: string
          created_at: string
          deleted_at: string | null
          duration: number | null
          expires_at: string | null
          height: number | null
          id: string
          kind: string | null
          mime: string | null
          owner_id: string
          published_at: string | null
          state: string
          width: number | null
        }
        ComputedFields: never
        Insert: {
          audience?: string
          created_at?: string
          deleted_at?: string | null
          duration?: number | null
          expires_at?: string | null
          height?: number | null
          id?: string
          kind?: string | null
          mime?: string | null
          owner_id: string
          published_at?: string | null
          state?: string
          width?: number | null
        }
        Update: {
          audience?: string
          created_at?: string
          deleted_at?: string | null
          duration?: number | null
          expires_at?: string | null
          height?: number | null
          id?: string
          kind?: string | null
          mime?: string | null
          owner_id?: string
          published_at?: string | null
          state?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "stories_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      story_compositions: {
        Row: {
          composition: NonNullable<Json>
          story_id: string
        }
        ComputedFields: never
        Insert: {
          composition?: NonNullable<Json>
          story_id: string
        }
        Update: {
          composition?: NonNullable<Json>
          story_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "story_compositions_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: true
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      story_likes: {
        Row: {
          created_at: string
          story_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          story_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          story_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "story_likes_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "story_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      story_media: {
        Row: {
          path: string
          ready: boolean
          story_id: string
          variant: string
        }
        ComputedFields: never
        Insert: {
          path: string
          ready?: boolean
          story_id: string
          variant: string
        }
        Update: {
          path?: string
          ready?: boolean
          story_id?: string
          variant?: string
        }
        Relationships: [
          {
            foreignKeyName: "story_media_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      story_operations: {
        Row: {
          audience: string
          created_at: string
          filename: string
          id: string
          kind: string
          mime: string
          owner_id: string
          path: string
          size: number
          status: string
        }
        ComputedFields: never
        Insert: {
          audience: string
          created_at?: string
          filename: string
          id: string
          kind: string
          mime: string
          owner_id: string
          path: string
          size: number
          status?: string
        }
        Update: {
          audience?: string
          created_at?: string
          filename?: string
          id?: string
          kind?: string
          mime?: string
          owner_id?: string
          path?: string
          size?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "story_operations_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      story_views: {
        Row: {
          story_id: string
          viewed_at: string
          viewer_id: string
        }
        ComputedFields: never
        Insert: {
          story_id: string
          viewed_at?: string
          viewer_id: string
        }
        Update: {
          story_id?: string
          viewed_at?: string
          viewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "story_views_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "story_views_viewer_id_fkey"
            columns: ["viewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_group_members: {
        Args: { _group: string; _members: string[] }
        Returns: undefined
      }
      can_view_freestyle: { Args: { _id: string }; Returns: boolean }
      can_view_story: { Args: { _id: string }; Returns: boolean }
      cancel_dm_media: { Args: { _id: string }; Returns: string }
      cancel_room_invites: { Args: { _room: string }; Returns: undefined }
      cancel_story: { Args: { _id: string }; Returns: string }
      create_dm_group: {
        Args: { _id: string; _members: string[]; _name: string }
        Returns: string
      }
      delete_story: { Args: { _id: string }; Returns: boolean }
      dm_conversation_with: { Args: { _other: string }; Returns: string }
      dm_unread_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          chat_id: string
          chat_kind: string
          unread: number
        }[]
      }
      finalize_composed_story: {
        Args: {
          _actor: string
          _composition: Json
          _duration: number
          _height: number
          _id: string
          _width: number
        }
        Returns: {
          audience: string
          expires_at: string
          id: string
          published_at: string
        }[]
      }
      finalize_dm_media: {
        Args: {
          _actor: string
          _duration: number
          _height: number
          _id: string
          _width: number
        }
        Returns: {
          body: string
          conversation_id: string
          created_at: string
          id: string
          kind: string
          media_duration: number | null
          media_height: number | null
          media_mime: string | null
          media_path: string | null
          media_size: number | null
          media_width: number | null
          sender_id: string
          seq: number
          story_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "dm_messages"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      finalize_story: {
        Args: {
          _actor: string
          _duration: number
          _height: number
          _id: string
          _width: number
        }
        Returns: {
          audience: string
          expires_at: string
          id: string
          published_at: string
        }[]
      }
      followed_by_mutuals: {
        Args: { _limit: number; _offset: number; _owner: string }
        Returns: {
          profile_id: string
          total: number
        }[]
      }
      freel_author_stats: {
        Args: { _id: string }
        Returns: {
          buddy_sends: number
          comment_opens: number
          likes: number
          swipes: number
          viewers: number
          views: number
        }[]
      }
      freestyle_stats: {
        Args: { _ids: string[] }
        Returns: {
          comments: number
          freestyle_id: string
          liked: boolean
          likes: number
        }[]
      }
      group_post: {
        Args: {
          _body: string
          _group: string
          _id: string
          _kind: string
          _sender: string
        }
        Returns: {
          body: string
          created_at: string
          group_id: string
          id: string
          kind: string
          sender_id: string | null
          seq: number
        }
        SetofOptions: {
          from: "*"
          to: "dm_group_messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      invited_to_room: { Args: { _room: string }; Returns: boolean }
      is_dm_participant: { Args: { _conv: string }; Returns: boolean }
      is_group_member: { Args: { _group: string }; Returns: boolean }
      leave_dm_group: { Args: { _group: string }; Returns: undefined }
      list_active_stories: {
        Args: { _after?: string; _after_id?: string; _owner: string }
        Returns: Json
      }
      list_profile_relations: {
        Args: { _limit: number; _mode: string; _offset: number; _user: string }
        Returns: {
          profile_id: string
          total: number
        }[]
      }
      mark_dm_read: {
        Args: { _conv: string; _seq: number }
        Returns: undefined
      }
      mark_group_read: {
        Args: { _group: string; _seq: number }
        Returns: undefined
      }
      notify: {
        Args: {
          _actor: string
          _body: string
          _entity: string
          _title: string
          _to: string
          _type: string
        }
        Returns: undefined
      }
      prepare_dm_media: {
        Args: {
          _body: string
          _ext: string
          _filename: string
          _id: string
          _kind: string
          _mime: string
          _size: number
          _to: string
        }
        Returns: {
          body: string
          conversation_id: string
          created_at: string
          filename: string
          id: string
          kind: string
          mime: string
          path: string
          recipient_id: string
          sender_id: string
          size: number
          status: string
        }[]
        SetofOptions: {
          from: "*"
          to: "dm_media_operations"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      prepare_story: {
        Args: {
          _audience: string
          _ext: string
          _filename: string
          _id: string
          _kind: string
          _mime: string
          _size: number
        }
        Returns: {
          audience: string
          created_at: string
          filename: string
          id: string
          kind: string
          mime: string
          owner_id: string
          path: string
          size: number
          status: string
        }[]
        SetofOptions: {
          from: "*"
          to: "story_operations"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      profile_follow_stats: {
        Args: { _ids: string[] }
        Returns: {
          buddies: number
          followers: number
          following: number
          profile_id: string
        }[]
      }
      record_authorized_beat_play: {
        Args: { _actor: string; _beat: string }
        Returns: undefined
      }
      record_beat_play: { Args: { _beat: string }; Returns: undefined }
      record_beat_use: { Args: { _beat: string }; Returns: undefined }
      record_freel_event: {
        Args: { _id: string; _kind: string }
        Returns: boolean
      }
      record_story_view: { Args: { _id: string }; Returns: string }
      register_push: {
        Args: {
          _auth: string
          _endpoint: string
          _p256dh: string
          _platform: string
          _ua: string
        }
        Returns: undefined
      }
      respond_invite: {
        Args: { _id: string; _status: string }
        Returns: string
      }
      send_dm: {
        Args: { _body: string; _id: string; _to: string }
        Returns: {
          body: string
          conversation_id: string
          created_at: string
          id: string
          kind: string
          sender_id: string
          seq: number
        }[]
      }
      send_group_dm: {
        Args: { _body: string; _group: string; _id: string }
        Returns: {
          body: string
          created_at: string
          group_id: string
          id: string
          kind: string
          sender_id: string | null
          seq: number
        }[]
        SetofOptions: {
          from: "*"
          to: "dm_group_messages"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      send_invite: {
        Args: {
          _bars: number
          _beat: string
          _room: string
          _to_username: string
          _turn_on: boolean
        }
        Returns: string
      }
      session_heartbeat: { Args: { _room: string }; Returns: number }
      set_close_friend: {
        Args: { _member: string; _present: boolean }
        Returns: boolean
      }
      set_freestyle_like: {
        Args: { _id: string; _liked: boolean }
        Returns: {
          liked: boolean
          likes: number
        }[]
      }
      set_my_role: {
        Args: { _role: Database["public"]["Enums"]["user_role"] }
        Returns: Database["public"]["Enums"]["user_role"]
      }
      set_story_like: {
        Args: { _id: string; _liked: boolean }
        Returns: boolean
      }
      share_post_dm: {
        Args: { _id: string; _post: string; _to: string }
        Returns: {
          body: string
          conversation_id: string
          created_at: string
          id: string
          kind: string
          media_duration: number | null
          media_height: number | null
          media_mime: string | null
          media_path: string | null
          media_size: number | null
          media_width: number | null
          sender_id: string
          seq: number
          story_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "dm_messages"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      story_dm: {
        Args: {
          _body: string
          _id: string
          _kind: string
          _story: string
          _to: string
        }
        Returns: {
          body: string
          conversation_id: string
          created_at: string
          id: string
          kind: string
          media_duration: number | null
          media_height: number | null
          media_mime: string | null
          media_path: string | null
          media_size: number | null
          media_width: number | null
          sender_id: string
          seq: number
          story_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "dm_messages"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      story_status: { Args: { _id: string }; Returns: Json }
      story_tray: { Args: Record<PropertyKey, never>; Returns: Json }
      story_viewers: { Args: { _id: string; _offset?: number }; Returns: Json }
    }
    Enums: {
      user_role: "freestyler" | "producer" | "both"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      user_role: ["freestyler", "producer", "both"],
    },
  },
} as const
