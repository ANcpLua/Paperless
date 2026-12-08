namespace PaperlessUI.Blazor.Models;

/// <summary>An auto-dismissing toast notification displayed in the bottom-right stack.</summary>
public sealed record ToastNotification(long Id, string Message, string Level);
