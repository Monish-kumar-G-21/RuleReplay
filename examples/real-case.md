# When a new cutoff still leaves someone outside the eligible branches

On March 5, 2026, RGUKT Basar announced an Axonify graduate engineering drive with an above-8.0 CGPA requirement for two B.Tech branches. On March 6 the cutoff became 7.5 and the registration window was extended to that afternoon.

Source: [RGUKT Basar Training & Placement Office, notices 194 and 195](https://hub2.rgukt.ac.in/hub/tnp/index/6). Search the archive by date if new entries move the page. This historical example is closed. The structured lines below are an adaptation of selected clauses, not a complete job description. The drive also had technical requirements.

## Reproduce the change

Create a private notice with these lines.

```text
Degree: B.Tech
Eligible branches: Electrical Engineering, Electronics & Communication Engineering
Minimum CGPA: Above 8.0
Batch: 2026
```

Add an amendment to the same opportunity.

```text
Revised minimum CGPA: 7.5
Deadline: 6 March 2026, 16:30 IST
```

Set the profile to B.Tech, Electrical Engineering, 2026 and 7.8. Look at **Checks**. The CGPA check should flip from fail to pass. The three remaining rules retain their V1 citations. Change the branch to Computer Science under **What if**. The CGPA still passes but the branch fails. The registration window remains closed regardless of these checks.

The tests use a separate synthetic fixture to exercise numeric boundaries. They are not estimates of real applicants or model accuracy.
