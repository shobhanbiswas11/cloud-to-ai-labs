import { Stack, RemovalPolicy } from "aws-cdk-lib";
import { Construct } from "constructs";
import { Bucket } from "aws-cdk-lib/aws-s3";
import { BucketDeployment, Source } from "aws-cdk-lib/aws-s3-deployment";
import { CfnVectorBucket, CfnIndex } from "aws-cdk-lib/aws-s3vectors";
import { CfnKnowledgeBase, CfnDataSource } from "aws-cdk-lib/aws-bedrock";
import { Role, ServicePrincipal, PolicyStatement } from "aws-cdk-lib/aws-iam";

// Lab 4: a docs folder in S3 becomes a knowledge base on S3 Vectors.
export class KnowledgeBase extends Construct {
  readonly knowledgeBaseId: string;
  readonly knowledgeBaseArn: string;
  readonly dataSourceId: string;

  constructor(scope: Construct, id: string) {
    super(scope, id);
    const { account, region } = Stack.of(this);
    const EMBEDDING = `arn:aws:bedrock:${region}::foundation-model/amazon.titan-embed-text-v2:0`;

    // 1. the documents: ./docs is copied to a private bucket on every deploy
    const docs = new Bucket(this, "Docs", {
      enforceSSL: true,
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });
    new BucketDeployment(this, "Upload", { sources: [Source.asset("docs")], destinationBucket: docs });

    // 2. where the vectors live: an S3 vector bucket with one index
    const vectors = new CfnVectorBucket(this, "Vectors", {});
    const index = new CfnIndex(this, "Index", {
      vectorBucketArn: vectors.attrVectorBucketArn,
      dataType: "float32",
      dimension: 1024,                                    // Titan Text Embeddings V2 default
      distanceMetric: "cosine",
      metadataConfiguration: {
        // the chunk text and the service's own metadata are too big to filter on
        nonFilterableMetadataKeys: ["AMAZON_BEDROCK_TEXT", "AMAZON_BEDROCK_METADATA"],
      },
    });

    // 3. the role the knowledge base uses to read docs, embed them and write vectors
    const role = new Role(this, "Role", {
      assumedBy: new ServicePrincipal("bedrock.amazonaws.com", {
        conditions: {
          StringEquals: { "aws:SourceAccount": account },
          ArnLike: { "aws:SourceArn": `arn:aws:bedrock:${region}:${account}:knowledge-base/*` },
        },
      }),
    });
    docs.grantRead(role);
    role.addToPolicy(new PolicyStatement({ actions: ["bedrock:InvokeModel"], resources: [EMBEDDING] }));
    role.addToPolicy(new PolicyStatement({
      actions: ["s3vectors:PutVectors", "s3vectors:GetVectors", "s3vectors:DeleteVectors", "s3vectors:QueryVectors", "s3vectors:GetIndex"],
      resources: [index.attrIndexArn],
    }));

    // 4. the knowledge base and its data source
    const kb = new CfnKnowledgeBase(this, "KB", {
      name: `cloud-to-ai-${Stack.of(this).stackName}`,
      roleArn: role.roleArn,
      knowledgeBaseConfiguration: {
        type: "VECTOR",
        vectorKnowledgeBaseConfiguration: { embeddingModelArn: EMBEDDING },
      },
      storageConfiguration: {
        type: "S3_VECTORS",
        s3VectorsConfiguration: { indexArn: index.attrIndexArn },
      },
    });
    kb.node.addDependency(role);                           // the policy must exist before the KB checks it

    const source = new CfnDataSource(this, "Source", {
      knowledgeBaseId: kb.attrKnowledgeBaseId,
      name: "docs",
      dataSourceConfiguration: { type: "S3", s3Configuration: { bucketArn: docs.bucketArn } },
      vectorIngestionConfiguration: {
        chunkingConfiguration: {
          chunkingStrategy: "FIXED_SIZE",
          fixedSizeChunkingConfiguration: { maxTokens: 300, overlapPercentage: 20 },
        },
      },
      dataDeletionPolicy: "DELETE",                        // remove a doc's vectors when the doc goes
    });

    this.knowledgeBaseId = kb.attrKnowledgeBaseId;
    this.knowledgeBaseArn = kb.attrKnowledgeBaseArn;
    this.dataSourceId = source.attrDataSourceId;
  }
}
