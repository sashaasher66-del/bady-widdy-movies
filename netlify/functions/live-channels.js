const { createClient } = require("@supabase/supabase-js");

exports.handler = async () => {
  try {
    const supabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SECRET_KEY
    );

    const { data, error } = await supabase
      .from("live_channels")
      .select("id,name,category,logo_key,stream_url,is_active")
      .eq("is_active", true)
      .order("created_at", { ascending: false });

    if (error) throw error;

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(data)
    };
  } catch (error) {
    console.error("Live TV error:", error.message, error.details, error.hint);

    return {
      statusCode: 500,
      body: JSON.stringify({
        message: "Imeshindikana kupata channels."
      })
    };
  }
};
