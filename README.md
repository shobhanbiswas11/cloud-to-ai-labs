# Cloud to AI · labs

The starter and the lab files for the Cloud to AI course on learnwithshobhan.com.

- The repo root is the **Lab 0 starter**: an empty CDK stack (`CloudToAi-dev`) and `npm run check -- lab-0`.
- `labs/<lesson-id>/` holds the full, tested version of each lab. If your agent's code goes wrong, diff against it.

```bash
npm install
npm run check -- lab-0
npx cdk deploy CloudToAi-dev
npx cdk destroy CloudToAi-dev   # every lab ends with a teardown
```

Needs Node.js 20+, the AWS CLI v2 and an AWS account (not the root user). Region defaults to `ap-south-1`; set `AWS_REGION` to change it.
