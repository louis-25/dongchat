export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      chat_room_participants: {
        Row: {
          joined_at: string;
          last_read_message_id: number | null;
          muted: boolean;
          room_id: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          joined_at?: string;
          last_read_message_id?: number | null;
          muted?: boolean;
          room_id: number;
          user_id: string;
        };
        Update: {
          joined_at?: string;
          last_read_message_id?: number | null;
          muted?: boolean;
          room_id?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chat_room_participants_room_id_fkey";
            columns: ["room_id"];
            isOneToOne: false;
            referencedRelation: "chat_rooms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "chat_room_participants_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      chat_rooms: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: number;
          is_coach: boolean;
          is_group: boolean;
          name: string | null;
          notice_message_id: number | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: never;
          is_coach?: boolean;
          is_group?: boolean;
          name?: string | null;
          notice_message_id?: number | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: never;
          is_coach?: boolean;
          is_group?: boolean;
          name?: string | null;
          notice_message_id?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chat_rooms_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "chat_rooms_notice_message_id_fkey";
            columns: ["notice_message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
        ];
      };
      coach_plans: {
        Row: {
          created_at: string;
          id: number;
          model: string;
          plan: NonNullable<Json>;
          plan_date: string;
          request_id: number | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: never;
          model: string;
          plan: NonNullable<Json>;
          plan_date: string;
          request_id?: number | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: never;
          model?: string;
          plan?: NonNullable<Json>;
          plan_date?: string;
          request_id?: number | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "coach_plans_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "coach_requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "coach_plans_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      coach_profiles: {
        Row: {
          coach_room_id: number | null;
          days_per_week: number;
          goal: string;
          injuries: string[];
          injury_note: string | null;
          level: string;
          one_rm: NonNullable<Json>;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          coach_room_id?: number | null;
          days_per_week: number;
          goal: string;
          injuries?: string[];
          injury_note?: string | null;
          level: string;
          one_rm?: NonNullable<Json>;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          coach_room_id?: number | null;
          days_per_week?: number;
          goal?: string;
          injuries?: string[];
          injury_note?: string | null;
          level?: string;
          one_rm?: NonNullable<Json>;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "coach_profiles_coach_room_id_fkey";
            columns: ["coach_room_id"];
            isOneToOne: false;
            referencedRelation: "chat_rooms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "coach_profiles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      coach_requests: {
        Row: {
          created_at: string;
          error_code: string | null;
          finished_at: string | null;
          id: number;
          plan_date: string;
          request_date: string;
          source: string;
          status: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          error_code?: string | null;
          finished_at?: string | null;
          id?: never;
          plan_date: string;
          request_date: string;
          source: string;
          status?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          error_code?: string | null;
          finished_at?: string | null;
          id?: never;
          plan_date?: string;
          request_date?: string;
          source?: string;
          status?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "coach_requests_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      friends: {
        Row: {
          created_at: string;
          id: number;
          receiver_id: string;
          requester_id: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: never;
          receiver_id: string;
          requester_id: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: never;
          receiver_id?: string;
          requester_id?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "friends_receiver_id_fkey";
            columns: ["receiver_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "friends_requester_id_fkey";
            columns: ["requester_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      message_reactions: {
        Row: {
          created_at: string;
          message_id: number;
          reaction: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          message_id: number;
          reaction: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          message_id?: number;
          reaction?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "message_reactions_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "message_reactions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      messages: {
        Row: {
          coach_plan_id: number | null;
          content: string;
          created_at: string;
          deleted_at: string | null;
          edited_at: string | null;
          id: number;
          image_path: string | null;
          image_paths: string[] | null;
          kind: string;
          poll_id: number | null;
          reply_to_id: number | null;
          room_id: number;
          sender_id: string | null;
          sticker: string | null;
        };
        ComputedFields: never;
        Insert: {
          coach_plan_id?: number | null;
          content: string;
          created_at?: string;
          deleted_at?: string | null;
          edited_at?: string | null;
          id?: never;
          image_path?: string | null;
          image_paths?: string[] | null;
          kind?: string;
          poll_id?: number | null;
          reply_to_id?: number | null;
          room_id: number;
          sender_id?: string | null;
          sticker?: string | null;
        };
        Update: {
          coach_plan_id?: number | null;
          content?: string;
          created_at?: string;
          deleted_at?: string | null;
          edited_at?: string | null;
          id?: never;
          image_path?: string | null;
          image_paths?: string[] | null;
          kind?: string;
          poll_id?: number | null;
          reply_to_id?: number | null;
          room_id?: number;
          sender_id?: string | null;
          sticker?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "messages_coach_plan_id_fkey";
            columns: ["coach_plan_id"];
            isOneToOne: false;
            referencedRelation: "coach_plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_poll_id_fkey";
            columns: ["poll_id"];
            isOneToOne: false;
            referencedRelation: "polls";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_reply_to_id_fkey";
            columns: ["reply_to_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_room_id_fkey";
            columns: ["room_id"];
            isOneToOne: false;
            referencedRelation: "chat_rooms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_sender_id_fkey";
            columns: ["sender_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      movements: {
        Row: {
          aliases: string[];
          category: string;
          cue: string;
          id: number;
          measure: string;
          name_en: string;
          name_ko: string;
          slug: string;
          video_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          aliases?: string[];
          category: string;
          cue: string;
          id?: never;
          measure: string;
          name_en: string;
          name_ko: string;
          slug: string;
          video_url?: string | null;
        };
        Update: {
          aliases?: string[];
          category?: string;
          cue?: string;
          id?: never;
          measure?: string;
          name_en?: string;
          name_ko?: string;
          slug?: string;
          video_url?: string | null;
        };
        Relationships: [];
      };
      poll_options: {
        Row: {
          added_by: string | null;
          created_at: string;
          id: number;
          label: string;
          poll_id: number;
        };
        ComputedFields: never;
        Insert: {
          added_by?: string | null;
          created_at?: string;
          id?: never;
          label: string;
          poll_id: number;
        };
        Update: {
          added_by?: string | null;
          created_at?: string;
          id?: never;
          label?: string;
          poll_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: "poll_options_added_by_fkey";
            columns: ["added_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "poll_options_poll_id_fkey";
            columns: ["poll_id"];
            isOneToOne: false;
            referencedRelation: "polls";
            referencedColumns: ["id"];
          },
        ];
      };
      poll_votes: {
        Row: {
          created_at: string;
          option_id: number;
          poll_id: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          option_id: number;
          poll_id: number;
          user_id: string;
        };
        Update: {
          created_at?: string;
          option_id?: number;
          poll_id?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "poll_votes_option_id_fkey";
            columns: ["option_id"];
            isOneToOne: false;
            referencedRelation: "poll_options";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "poll_votes_poll_id_fkey";
            columns: ["poll_id"];
            isOneToOne: false;
            referencedRelation: "polls";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "poll_votes_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      polls: {
        Row: {
          allow_add: boolean;
          anonymous: boolean;
          closed_at: string | null;
          closes_at: string | null;
          created_at: string;
          creator_id: string | null;
          id: number;
          multiple: boolean;
          question: string;
          room_id: number;
        };
        ComputedFields: never;
        Insert: {
          allow_add?: boolean;
          anonymous?: boolean;
          closed_at?: string | null;
          closes_at?: string | null;
          created_at?: string;
          creator_id?: string | null;
          id?: never;
          multiple?: boolean;
          question: string;
          room_id: number;
        };
        Update: {
          allow_add?: boolean;
          anonymous?: boolean;
          closed_at?: string | null;
          closes_at?: string | null;
          created_at?: string;
          creator_id?: string | null;
          id?: never;
          multiple?: boolean;
          question?: string;
          room_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: "polls_creator_id_fkey";
            columns: ["creator_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "polls_room_id_fkey";
            columns: ["room_id"];
            isOneToOne: false;
            referencedRelation: "chat_rooms";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_url: string | null;
          created_at: string;
          id: string;
          is_bot: boolean;
          nickname: string | null;
          status_message: string | null;
          updated_at: string;
          username: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_url?: string | null;
          created_at?: string;
          id: string;
          is_bot?: boolean;
          nickname?: string | null;
          status_message?: string | null;
          updated_at?: string;
          username: string;
        };
        Update: {
          avatar_url?: string | null;
          created_at?: string;
          id?: string;
          is_bot?: boolean;
          nickname?: string | null;
          status_message?: string | null;
          updated_at?: string;
          username?: string;
        };
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          auth: string;
          created_at: string;
          endpoint: string;
          id: number;
          p256dh: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          auth: string;
          created_at?: string;
          endpoint: string;
          id?: never;
          p256dh: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          auth?: string;
          created_at?: string;
          endpoint?: string;
          id?: never;
          p256dh?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      wods: {
        Row: {
          content: string | null;
          created_by: string | null;
          is_rest: boolean;
          title: string | null;
          updated_at: string;
          wod_date: string;
        };
        ComputedFields: never;
        Insert: {
          content?: string | null;
          created_by?: string | null;
          is_rest?: boolean;
          title?: string | null;
          updated_at?: string;
          wod_date: string;
        };
        Update: {
          content?: string | null;
          created_by?: string | null;
          is_rest?: boolean;
          title?: string | null;
          updated_at?: string;
          wod_date?: string;
        };
        Relationships: [
          {
            foreignKeyName: "wods_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      workout_log_entries: {
        Row: {
          calories: number | null;
          distance_m: number | null;
          duration_sec: number | null;
          id: number;
          log_id: number;
          movement_id: number;
          position: number;
          reps: number | null;
          sets: number | null;
          weight_kg: number | null;
        };
        ComputedFields: never;
        Insert: {
          calories?: number | null;
          distance_m?: number | null;
          duration_sec?: number | null;
          id?: never;
          log_id: number;
          movement_id: number;
          position: number;
          reps?: number | null;
          sets?: number | null;
          weight_kg?: number | null;
        };
        Update: {
          calories?: number | null;
          distance_m?: number | null;
          duration_sec?: number | null;
          id?: never;
          log_id?: number;
          movement_id?: number;
          position?: number;
          reps?: number | null;
          sets?: number | null;
          weight_kg?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "workout_log_entries_log_id_fkey";
            columns: ["log_id"];
            isOneToOne: false;
            referencedRelation: "workout_logs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "workout_log_entries_movement_id_fkey";
            columns: ["movement_id"];
            isOneToOne: false;
            referencedRelation: "movements";
            referencedColumns: ["id"];
          },
        ];
      };
      workout_logs: {
        Row: {
          created_at: string;
          id: number;
          log_date: string;
          memo: string | null;
          rpe: string;
          updated_at: string;
          user_id: string;
          wod_done: boolean;
          wod_result: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: never;
          log_date: string;
          memo?: string | null;
          rpe: string;
          updated_at?: string;
          user_id: string;
          wod_done: boolean;
          wod_result?: string | null;
        };
        Update: {
          created_at?: string;
          id?: never;
          log_date?: string;
          memo?: string | null;
          rpe?: string;
          updated_at?: string;
          user_id?: string;
          wod_done?: boolean;
          wod_result?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "workout_logs_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      accept_invite: {
        Args: { p_code: string };
        Returns: {
          already: boolean;
          username: string;
        }[];
      };
      add_poll_option: {
        Args: { p_label: string; p_poll_id: number };
        Returns: number;
      };
      admin_ban: {
        Args: { p_reason?: string; p_until: string; p_user_id: string };
        Returns: undefined;
      };
      admin_create_webhook: {
        Args: { p_name: string; p_room_id: number };
        Returns: string;
      };
      admin_delete_webhook: { Args: { p_id: number }; Returns: undefined };
      admin_force_logout: { Args: { p_user_id: string }; Returns: undefined };
      admin_get_coach_settings: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      admin_list_rooms: {
        Args: { p_limit?: number; p_page?: number };
        Returns: Json;
      };
      admin_list_users: {
        Args: {
          p_limit?: number;
          p_order?: string;
          p_page?: number;
          p_sort?: string;
        };
        Returns: Json;
      };
      admin_list_webhooks: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_post_week_to_box_room: {
        Args: { p_week_start: string };
        Returns: undefined;
      };
      admin_rotate_webhook: { Args: { p_id: number }; Returns: string };
      admin_set_box_room: { Args: { p_room_id: number | null }; Returns: undefined };
      admin_unban: { Args: { p_user_id: string }; Returns: undefined };
      admin_upsert_wods: {
        Args: { p_items: Json; p_week_start: string };
        Returns: undefined;
      };
      close_poll: { Args: { p_poll_id: number }; Returns: undefined };
      coach_deliver: {
        Args: { p_model: string; p_plan: Json; p_request_id: number };
        Returns: number;
      };
      coach_fail: {
        Args: { p_error_code: string; p_request_id: number };
        Returns: undefined;
      };
      create_poll: {
        Args: {
          p_allow_add: boolean;
          p_anonymous: boolean;
          p_closes_at: string | null;
          p_multiple: boolean;
          p_options: string[];
          p_question: string;
          p_room_id: number;
        };
        Returns: number;
      };
      create_room: {
        Args: { p_is_group: boolean; p_name: string; p_usernames: string[] };
        Returns: number;
      };
      create_webhook:
        | { Args: { p_name: string; p_room_id: number }; Returns: string }
        | { Args: { p_name: string; p_usernames: string[] }; Returns: string };
      delete_message: { Args: { p_id: number }; Returns: undefined };
      delete_webhook: { Args: { p_id: number }; Returns: undefined };
      edit_message: {
        Args: { p_content: string; p_id: number };
        Returns: undefined;
      };
      get_me: { Args: Record<PropertyKey, never>; Returns: Json };
      get_my_invite_code: { Args: Record<PropertyKey, never>; Returns: string };
      get_poll: { Args: { p_poll_id: number }; Returns: Json };
      invite_to_room: {
        Args: { p_room_id: number; p_usernames: string[] };
        Returns: undefined;
      };
      is_username_available: { Args: { p_username: string }; Returns: boolean };
      kick_member: {
        Args: { p_room_id: number; p_user_id: string };
        Returns: undefined;
      };
      leave_room: { Args: { p_room_id: number }; Returns: undefined };
      list_my_rooms: {
        Args: Record<PropertyKey, never>;
        Returns: {
          created_at: string;
          is_group: boolean;
          last_message_at: string;
          last_message_content: string;
          last_message_deleted: boolean;
          last_message_id: number;
          last_message_sender_id: string;
          last_message_sticker: string;
          member_count: number;
          muted: boolean;
          name: string;
          room_id: number;
          unread_count: number;
        }[];
      };
      mark_read: { Args: { p_room_id: number }; Returns: number };
      open_direct_room: { Args: { p_username: string }; Returns: number };
      preview_invite: {
        Args: { p_code: string };
        Returns: {
          avatar_url: string;
          nickname: string;
          username: string;
        }[];
      };
      push_targets: {
        Args: { p_message_id: number };
        Returns: {
          auth: string;
          body: string;
          endpoint: string;
          image_path: string;
          p256dh: string;
          room_id: number;
          sticker: string;
          title: string;
        }[];
      };
      register_push_subscription: {
        Args: { p_auth: string; p_endpoint: string; p_p256dh: string };
        Returns: undefined;
      };
      request_coach_plan: { Args: Record<PropertyKey, never>; Returns: number };
      reset_my_invite_code: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      respond_friend_request: {
        Args: { p_action: string; p_id: number };
        Returns: undefined;
      };
      rotate_webhook: { Args: { p_id: number }; Returns: string };
      save_workout_log: {
        Args: {
          p_date: string;
          p_entries: Json;
          p_memo: string | null;
          p_rpe: string;
          p_wod_done: boolean;
          p_wod_result: string | null;
        };
        Returns: Json;
      };
      search_messages: {
        Args: { p_before_id: number | null; p_query: string; p_room_id: number };
        Returns: {
          content: string;
          created_at: string;
          id: number;
          sender_id: string;
          sender_name: string;
        }[];
      };
      send_friend_request: {
        Args: { p_username: string };
        Returns: {
          created_at: string;
          id: number;
          receiver_id: string;
          requester_id: string;
          status: string;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "friends";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_reaction: {
        Args: { p_message_id: number; p_reaction: string };
        Returns: undefined;
      };
      set_room_muted: {
        Args: { p_muted: boolean; p_room_id: number };
        Returns: undefined;
      };
      set_room_notice: {
        Args: { p_message_id: number | null; p_room_id: number };
        Returns: undefined;
      };
      upsert_coach_profile: {
        Args: {
          p_days_per_week: number;
          p_goal: string;
          p_injuries: string[];
          p_injury_note: string | null;
          p_level: string;
          p_one_rm: Json;
        };
        Returns: number;
      };
      vote_poll: {
        Args: { p_option_ids: number[]; p_poll_id: number };
        Returns: undefined;
      };
      webhook_post: {
        Args: { p_parts: string[]; p_token: string };
        Returns: number;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const;
