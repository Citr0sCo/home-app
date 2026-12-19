using HomeBoxLanding.Api.Features.HealthCheck;
using HomeBoxLanding.Api.Features.HealthCheck.Types;
using NUnit.Framework;

namespace HomeBoxLanding.Api.Tests.Features.HealthCheck;

[TestFixture]
public class HealthCheckResultsTests
{
    private static readonly DateTime Now = new(2026, 12, 6, 12, 0, 0, DateTimeKind.Unspecified);

    [Test]
    public void LatestPerLinkKeepsOnlyTheNewestRecordOfEachLink()
    {
        var first = Guid.NewGuid();
        var second = Guid.NewGuid();

        var latest = HealthCheckResults.LatestPerLink(new[]
        {
            Record(first, Now.AddMinutes(-30), 500),
            Record(first, Now, 200),
            Record(second, Now.AddMinutes(-15), 404)
        });

        Assert.That(latest, Has.Count.EqualTo(2));
        Assert.That(latest.Single(record => record.LinkIdentifier == first).StatusCode, Is.EqualTo(200));
        Assert.That(latest.Single(record => record.LinkIdentifier == second).StatusCode, Is.EqualTo(404));
    }

    [Test]
    public void LatestPerLinkReturnsOneRecordWhenTimestampsTie()
    {
        var link = Guid.NewGuid();

        var latest = HealthCheckResults.LatestPerLink(new[]
        {
            Record(link, Now, 200),
            Record(link, Now, 500)
        });

        Assert.That(latest, Has.Count.EqualTo(1));
    }

    [Test]
    public void ToResponseMarksTimestampsAsUtc()
    {
        var link = Guid.NewGuid();

        var response = HealthCheckResults.ToResponse(new[] { Record(link, Now, 200) });

        var result = response.Results.Single();
        Assert.That(result.LinkIdentifier, Is.EqualTo(link));
        Assert.That(result.StatusCode, Is.EqualTo(200));
        Assert.That(result.DurationInMilliseconds, Is.EqualTo(42));
        Assert.That(result.RecordedAt.Kind, Is.EqualTo(DateTimeKind.Utc));
        Assert.That(result.RecordedAt, Is.EqualTo(DateTime.SpecifyKind(Now, DateTimeKind.Utc)));
    }

    private static HealthCheckHistoryRecord Record(Guid link, DateTime recordedAt, int statusCode)
    {
        return new HealthCheckHistoryRecord
        {
            Identifier = Guid.NewGuid(),
            LinkIdentifier = link,
            RecordedAt = recordedAt,
            StatusCode = statusCode,
            StatusDescription = statusCode.ToString(),
            DurationInMilliseconds = 42
        };
    }
}
