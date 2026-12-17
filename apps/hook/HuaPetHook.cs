// Filter automatic reviews and Codex lifecycle and question events and send only metadata to the local HuaPet pipe.
using System;
using System.IO;
using System.IO.Pipes;
using System.Runtime.Serialization;
using System.Runtime.Serialization.Json;
using System.Text;
using System.Text.RegularExpressions;

[DataContract]
internal sealed class CodexEvent
{
    [DataMember] public string hook_event_name { get; set; }
    [DataMember] public string approvals_reviewer { get; set; }
    [DataMember] public string permission_mode { get; set; }
    [DataMember] public string tool_name { get; set; }
    [DataMember] public string session_id { get; set; }
    [DataMember] public string turn_id { get; set; }
    [DataMember] public string agent_id { get; set; }
    [DataMember] public string agent_type { get; set; }
    [DataMember] public string last_assistant_message { get; set; }
}

internal static class HuaPetHook
{
    private static bool ValidId(string value)
    {
        return value != null && Regex.IsMatch(value, @"\A[a-zA-Z0-9_-]{1,128}\z");
    }

    private static void Main(string[] args)
    {
        Guid channel;
        if (args.Length != 1 || !Guid.TryParseExact(args[0], "D", out channel)) return;
        try
        {
            var at = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            using (var input = Console.OpenStandardInput())
            using (var data = new MemoryStream())
            {
                var chunk = new byte[8192];
                int count;
                while ((count = input.Read(chunk, 0, chunk.Length)) > 0)
                {
                    if (data.Length + count > 4194304) return;
                    data.Write(chunk, 0, count);
                }
                data.Position = 0;
                var reader = new DataContractJsonSerializer(typeof(CodexEvent));
                var e = (CodexEvent)reader.ReadObject(data);
                if (e == null || !String.IsNullOrEmpty(e.agent_id) || !String.IsNullOrEmpty(e.agent_type)) return;
                var approval = e.hook_event_name == "PermissionRequest";
                if (approval && (e.approvals_reviewer == "auto_review" || e.permission_mode == "dontAsk" || e.permission_mode == "bypassPermissions")) return;
                switch (e.hook_event_name)
                {
                    case "SessionEnd": break;
                    case "PreToolUse":
                    case "PostToolUse":
                        if (e.tool_name != "request_user_input" &&
                            e.tool_name != "message_user__request_user_input" &&
                            e.tool_name != "mcp__message_user__request_user_input" &&
                            !(e.hook_event_name == "PreToolUse" && e.tool_name == "request_user_input_async")) return;
                        goto case "UserPromptSubmit";
                    case "UserPromptSubmit":
                    case "PermissionRequest":
                    case "Stop":
                    case "Interrupt":
                        if (!ValidId(e.turn_id)) return;
                        break;
                    default: return;
                }
                if (!ValidId(e.session_id)) return;
                var packet = String.Format(System.Globalization.CultureInfo.InvariantCulture,
                    "{{\"event\":\"{0}\",\"session\":\"{1}\",\"at\":{2},\"reply\":{3}{4}{5}}}",
                    e.hook_event_name, e.session_id, at,
                    String.IsNullOrEmpty(e.last_assistant_message) ? "false" : "true",
                    ValidId(e.turn_id) ? ",\"turn\":\"" + e.turn_id + "\"" : "",
                    approval && e.approvals_reviewer == "user" ? ",\"manual\":true" : "");
                var bytes = Encoding.UTF8.GetBytes(packet);
                using (var pipe = new NamedPipeClientStream(".", "huapet-" + channel, PipeDirection.Out))
                {
                    pipe.Connect(150);
                    pipe.Write(bytes, 0, bytes.Length);
                }
            }
        }
        catch (Exception)
        {
            // Missing listener or malformed input must never change a Codex decision.
        }
    }
}
